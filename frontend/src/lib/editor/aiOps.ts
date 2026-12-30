import { cloneDoc } from "@/lib/editor/document";
import { defaultClip, DEFAULT_STYLE, uid } from "@/lib/editor/defaults";
import {
  clampClipStart,
  clipDuration,
  clipEnd,
  findAsset,
  findClip,
  splitClip,
  timelineDuration,
} from "@/lib/editor/timeline";
import type { EditorDoc, TimelineClip, Track } from "@/lib/editor/types";

/**
 * Local, deterministic assistant operations. Every command produces a preview
 * (a list of human-readable operations + the full proposed document) and never
 * touches the project until the user clicks "Appliquer".
 */

export type AiOpKind =
  | "replace-subtitles"
  | "remove-subtitles"
  | "move"
  | "shorten"
  | "delete"
  | "split"
  | "speed"
  | "volume"
  | "add-title"
  | "trim-silences"
  | "assemble";

export type AiOp = {
  id: string;
  kind: AiOpKind;
  clipId?: string;
  label: string;
  detail: string;
  before: string;
  after: string;
};

export type AiCueField = {
  clipId: string;
  text: string;
};

export type AiProposal = {
  id: string;
  command: string;
  title: string;
  scope: string;
  ops: AiOp[];
  /** Credit cost shown before applying. Local timeline operations are always free. */
  credits: number;
  /** Proposed document. `null` when nothing can be applied. */
  nextDoc: EditorDoc | null;
  note?: string;
  hint?: string;
  editableCues?: AiCueField[];
};

export type AiProposalOptions = {
  isEn: boolean;
  selectedClipId: string | null;
  playhead: number;
  peaks?: Record<string, number[]>;
  fallbackScript?: string;
};

const MAX_SUBTITLE_CUES = 12;

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function formatOpTime(seconds: number) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${String(minutes).padStart(2, "0")}:${rest.toFixed(1).padStart(4, "0")}`;
}

const RATIO_TOKENS = new Set(["9:16", "16:9", "1:1", "4:5", "4:3", "3:4"]);

/** Read the first timecode (mm:ss.s or 12.4 s) of a command, ignoring aspect ratios like 9:16. */
export function parseCommandTime(text: string): number | null {
  for (const match of text.matchAll(/(\d{1,2}):([0-5]\d)(?:[.,](\d{1,2}))?/g)) {
    if (RATIO_TOKENS.has(match[0])) continue;
    const minutes = Number(match[1]);
    const seconds = Number(match[2]);
    const fraction = match[3] ? Number(`0.${match[3]}`) : 0;
    return minutes * 60 + seconds + fraction;
  }
  const secondsMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(?:s\b|sec\b|secondes?\b|seconds?\b)/);
  if (secondsMatch) return Number(secondsMatch[1].replace(",", "."));
  return null;
}

function clipName(doc: EditorDoc, clip: TimelineClip, isEn: boolean) {
  const asset = findAsset(doc, clip.assetId);
  if (asset) return asset.name;
  if (clip.text.trim()) return clip.text.trim();
  return isEn ? "Clip" : "Plan";
}

function scriptToCues(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const parts = clean
    .split(/(?<=[.!?…])\s+/)
    .flatMap((part) => {
      const value = part.trim();
      if (!value) return [];
      if (value.length <= 42) return [value];
      const words = value.split(" ");
      const chunks: string[] = [];
      let line = "";
      for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (next.length > 42 && line) {
          chunks.push(line);
          line = word;
        } else {
          line = next;
        }
      }
      if (line) chunks.push(line);
      return chunks;
    })
    .filter(Boolean);
  return parts.slice(0, MAX_SUBTITLE_CUES);
}

function patchClip(
  doc: EditorDoc,
  trackId: string,
  clipId: string,
  patch: Partial<TimelineClip>,
): EditorDoc {
  return {
    ...doc,
    tracks: doc.tracks.map((track) =>
      track.id === trackId
        ? { ...track, clips: track.clips.map((clip) => (clip.id === clipId ? { ...clip, ...patch } : clip)) }
        : track,
    ),
  };
}

function scopeLabel(trackName: string, clipNameText: string, isEn: boolean) {
  return isEn
    ? `Selected clip “${clipNameText}” · track “${trackName}” only`
    : `Plan sélectionné « ${clipNameText} » · piste « ${trackName} » uniquement`;
}

function noSelectionProposal(base: Omit<AiProposal, "scope" | "ops" | "credits" | "nextDoc">, isEn: boolean): AiProposal {
  return {
    ...base,
    scope: isEn ? "No selection" : "Aucune sélection",
    ops: [],
    credits: 0,
    nextDoc: null,
    hint: isEn
      ? "Select a clip on the timeline first: the command only applies to the selected clip."
      : "Sélectionne d’abord un plan sur la timeline : la commande ne s’applique qu’au plan sélectionné.",
  };
}

function selectionProposal(
  doc: EditorDoc,
  base: Omit<AiProposal, "scope" | "ops" | "credits" | "nextDoc">,
  options: AiProposalOptions,
  build: (track: Track, clip: TimelineClip, name: string) => {
    title: string;
    ops: AiOp[];
    nextDoc: EditorDoc;
    note?: string;
    hint?: string;
  },
): AiProposal {
  const selection = findClip(doc, options.selectedClipId);
  if (!selection) return noSelectionProposal(base, options.isEn);
  const { track, clip } = selection;
  const name = clipName(doc, clip, options.isEn);
  const result = build(track, clip, name);
  return {
    ...base,
    ...result,
    scope: scopeLabel(track.name, name, options.isEn),
    credits: 0,
  };
}

function proposeSubtitles(
  doc: EditorDoc,
  base: Omit<AiProposal, "scope" | "ops" | "credits" | "nextDoc">,
  options: AiProposalOptions,
): AiProposal {
  const { isEn } = options;
  const subtitleTrack = doc.tracks.find((track) => track.kind === "subtitle");
  const existing = subtitleTrack ? [...subtitleTrack.clips].sort((a, b) => a.start - b.start) : [];
  const existingText = existing
    .map((clip) => clip.text.trim())
    .filter(Boolean)
    .join(" ");
  const fromExisting = existingText.length > 0;
  const fallback =
    options.fallbackScript?.trim() ||
    (isEn
      ? "Welcome to your new edit. Trim, move and export your shots in minutes."
      : "Bienvenue dans votre nouveau montage. Découpez, déplacez et exportez vos plans en quelques minutes.");
  let cues = scriptToCues(fromExisting ? existingText : fallback);
  const hasClips = doc.tracks.some((track) => track.clips.length > 0);
  const duration = timelineDuration(doc);
  const gap = 0.12;
  const startOffset = hasClips ? 0.25 : 0;
  let cueLength = 3.6;
  if (hasClips) {
    const available = Math.max(0.5, duration - startOffset);
    const fit = (available - gap * (cues.length - 1)) / Math.max(1, cues.length);
    const maxCues = Math.max(1, Math.floor((available + gap) / (0.5 + gap)));
    cues = cues.slice(0, Math.min(cues.length, maxCues));
    cueLength = Math.max(0.5, Math.min(3.8, fit));
  }
  const newClips = cues.map((text, index) =>
    defaultClip({
      start: clampClipStart(startOffset + index * (cueLength + gap)),
      inPoint: 0,
      outPoint: cueLength,
      text,
      style: { ...(existing[0]?.style ?? DEFAULT_STYLE) },
    }),
  );
  const track: Track = subtitleTrack
    ? { ...subtitleTrack, clips: newClips, hidden: false }
    : {
        id: uid("track"),
        kind: "subtitle",
        name: isEn ? "Subtitles" : "Sous-titres",
        locked: false,
        hidden: false,
        muted: false,
        clips: newClips,
      };
  const nextDoc: EditorDoc = {
    ...doc,
    tracks: subtitleTrack
      ? doc.tracks.map((item) => (item.id === subtitleTrack.id ? track : item))
      : [...doc.tracks, track],
  };
  const ops: AiOp[] = [
    ...existing.map((clip, index) => ({
      id: uid("op"),
      kind: "remove-subtitles" as const,
      clipId: clip.id,
      label: `${isEn ? "Existing subtitle" : "Sous-titre existant"} ${index + 1}`,
      detail: formatOpTime(clip.start),
      before: `« ${clip.text} »`,
      after: isEn ? "Removed" : "Retiré",
    })),
    ...newClips.map((clip, index) => ({
      id: uid("op"),
      kind: "replace-subtitles" as const,
      clipId: clip.id,
      label: `${isEn ? "Subtitle" : "Sous-titre"} ${index + 1} · ${formatOpTime(clip.start)} → ${formatOpTime(clip.start + clipDuration(clip))}`,
      detail: `${clipDuration(clip).toFixed(1)} s`,
      before: "—",
      after: `« ${clip.text} »`,
    })),
  ];
  return {
    ...base,
    title: isEn ? "Create subtitles" : "Créer les sous-titres",
    scope: isEn
      ? `Subtitles track “${track.name}” only · other tracks stay untouched`
      : `Piste « ${track.name} » (sous-titres) uniquement · les autres pistes restent intactes`,
    ops,
    credits: 0,
    nextDoc,
    editableCues: newClips.map((clip) => ({ clipId: clip.id, text: clip.text })),
    note: fromExisting
      ? isEn
        ? "Source text: the subtitles already on the Subtitles track. Edit the words before applying."
        : "Texte source : les sous-titres déjà présents sur la piste Sous-titres. Corrige les mots avant d’appliquer."
      : isEn
        ? "No transcript available: example cues are proposed. Edit each cue before applying."
        : "Aucune transcription disponible : des sous-titres d’exemple sont proposés. Corrige chaque bloc avant d’appliquer.",
  };
}

export function updateProposalCue(proposal: AiProposal, clipId: string, text: string): AiProposal {
  if (!proposal.nextDoc || !proposal.editableCues) return proposal;
  const nextDoc: EditorDoc = {
    ...proposal.nextDoc,
    tracks: proposal.nextDoc.tracks.map((track) => ({
      ...track,
      clips: track.clips.map((clip) => (clip.id === clipId ? { ...clip, text } : clip)),
    })),
  };
  return {
    ...proposal,
    nextDoc,
    editableCues: proposal.editableCues.map((cue) => (cue.clipId === clipId ? { ...cue, text } : cue)),
    ops: proposal.ops.map((op) => (op.clipId === clipId ? { ...op, after: `« ${text} »` } : op)),
  };
}

function proposeSilences(
  doc: EditorDoc,
  base: Omit<AiProposal, "scope" | "ops" | "credits" | "nextDoc">,
  options: AiProposalOptions,
): AiProposal {
  const { isEn } = options;
  const title = isEn ? "Trim silences" : "Couper les silences";
  const selection = findClip(doc, options.selectedClipId);
  if (!selection) return noSelectionProposal({ ...base, title }, isEn);
  const { track, clip } = selection;
  const name = clipName(doc, clip, isEn);
  const scope = scopeLabel(track.name, name, isEn);
  const fail = (hint: string): AiProposal => ({
    ...base,
    title,
    scope,
    ops: [],
    credits: 0,
    nextDoc: null,
    hint,
  });
  if (track.kind !== "voice" && track.kind !== "music") {
    return fail(
      isEn
        ? "Select an audio clip (voiceover or music). Video, image and subtitle clips are left untouched."
        : "Sélectionne un plan audio (voix off ou musique). Les plans vidéo, image et sous-titres ne sont pas touchés.",
    );
  }
  const asset = findAsset(doc, clip.assetId);
  const peaks = asset ? options.peaks?.[asset.id] : undefined;
  if (!asset || !peaks || peaks.length === 0) {
    return fail(
      isEn
        ? "Waveform unavailable for this clip: silence detection cannot run yet."
        : "Forme d’onde indisponible pour ce plan : la détection des silences ne peut pas encore s’exécuter.",
    );
  }
  const maxPeak = Math.max(...peaks);
  if (maxPeak <= 0) return fail(isEn ? "No audio signal detected in this clip." : "Aucun signal audio détecté dans ce plan.");
  const threshold = Math.max(0.02, maxPeak * 0.08);
  const bucket = asset.duration / peaks.length;
  const silences: Array<[number, number]> = [];
  let runStart: number | null = null;
  for (let index = 0; index <= peaks.length; index += 1) {
    const silent = index < peaks.length && peaks[index] < threshold;
    if (silent && runStart === null) runStart = index * bucket;
    if (!silent && runStart !== null) {
      const start = runStart;
      const end = index * bucket;
      runStart = null;
      const from = Math.max(start, clip.inPoint);
      const to = Math.min(end, clip.outPoint);
      if (to - from >= 0.3) silences.push([from, to]);
    }
  }
  if (silences.length === 0) {
    return fail(isEn ? "No silence of 0.3 s or more detected in the selection." : "Aucun silence de 0,3 s ou plus détecté dans la sélection.");
  }
  const kept: Array<[number, number]> = [];
  let cursor = clip.inPoint;
  for (const [from, to] of silences) {
    if (from - cursor > 0.08) kept.push([cursor, from]);
    cursor = Math.max(cursor, to);
  }
  if (clip.outPoint - cursor > 0.08) kept.push([cursor, clip.outPoint]);
  if (kept.length === 0) {
    return fail(isEn ? "The selection is only silence: shorten or delete it instead." : "La sélection ne contient que du silence : raccourcis-la ou supprime-la plutôt.");
  }
  const speed = Math.max(0.25, clip.speed);
  let playCursor = clip.start;
  const parts: TimelineClip[] = kept.map(([from, to], index) => {
    const part: TimelineClip = {
      ...clip,
      id: uid("clip"),
      inPoint: from,
      outPoint: to,
      start: playCursor,
      fadeIn: index === 0 ? clip.fadeIn : 0,
      fadeOut: index === kept.length - 1 ? clip.fadeOut : 0,
    };
    playCursor += (to - from) / speed;
    return part;
  });
  const nextDoc: EditorDoc = {
    ...doc,
    tracks: doc.tracks.map((item) =>
      item.id === track.id
        ? { ...item, clips: item.clips.flatMap((entry) => (entry.id === clip.id ? parts : [entry])) }
        : item,
    ),
  };
  const removed = silences.reduce((sum, [from, to]) => sum + (to - from) / speed, 0);
  const ops: AiOp[] = silences.map(([from, to], index) => ({
    id: uid("op"),
    kind: "trim-silences" as const,
    clipId: clip.id,
    label: `${isEn ? "Silence" : "Silence"} ${index + 1} · ${formatOpTime(from)} → ${formatOpTime(to)}`,
    detail: `−${((to - from) / speed).toFixed(1)} s`,
    before: isEn ? "Kept" : "Conservé",
    after: isEn ? "Removed" : "Retiré",
  }));
  return {
    ...base,
    title,
    scope,
    ops,
    credits: 0,
    nextDoc,
    note: isEn
      ? `Only the selected clip changes: ${parts.length} segment${parts.length > 1 ? "s" : ""} kept, ${removed.toFixed(1)} s of silence removed.`
      : `Seul le plan sélectionné change : ${parts.length} segment${parts.length > 1 ? "s" : ""} conservé${parts.length > 1 ? "s" : ""}, ${removed.toFixed(1)} s de silence retirée${removed > 1 ? "s" : ""}.`,
  };
}

function proposeAddTitle(
  doc: EditorDoc,
  command: string,
  raw: string,
  base: Omit<AiProposal, "scope" | "ops" | "credits" | "nextDoc">,
  options: AiProposalOptions,
): AiProposal {
  const { isEn } = options;
  const quoted = raw.match(/[«"“']([^»"”']{1,120})[»"”']/);
  const afterColon = raw.match(/:\s*(.+)$/);
  const text = (quoted?.[1] ?? afterColon?.[1] ?? (isEn ? "Title" : "Titre")).trim();
  const time = parseCommandTime(command) ?? options.playhead;
  const durationMatch = command.match(/(?:pendant|durant|for)\s*(\d+(?:[.,]\d+)?)\s*(?:s\b|sec|secondes?|seconds?)/);
  const cueDuration = Math.max(0.5, Math.min(30, durationMatch ? Number(durationMatch[1].replace(",", ".")) : 3));
  const start = clampClipStart(time);
  const subtitleTrack = doc.tracks.find((track) => track.kind === "subtitle");
  const style = subtitleTrack?.clips[0]?.style ? { ...subtitleTrack.clips[0].style } : { ...DEFAULT_STYLE };
  const clip = defaultClip({ start, inPoint: 0, outPoint: cueDuration, text, style });
  const nextDoc: EditorDoc = {
    ...doc,
    tracks: subtitleTrack
      ? doc.tracks.map((track) =>
          track.id === subtitleTrack.id ? { ...track, clips: [...track.clips, clip], hidden: false } : track,
        )
      : [
          ...doc.tracks,
          {
            id: uid("track"),
            kind: "subtitle" as const,
            name: isEn ? "Subtitles" : "Sous-titres",
            locked: false,
            hidden: false,
            muted: false,
            clips: [clip],
          },
        ],
  };
  const trackName = subtitleTrack?.name ?? (isEn ? "Subtitles" : "Sous-titres");
  return {
    ...base,
    title: isEn ? "Add title" : "Ajouter un titre",
    scope: isEn
      ? `Subtitles track “${trackName}” only · existing clips stay untouched`
      : `Piste « ${trackName} » (texte) uniquement · les plans existants restent intacts`,
    ops: [
      {
        id: uid("op"),
        kind: "add-title",
        clipId: clip.id,
        label: `${isEn ? "Title" : "Titre"} · ${formatOpTime(start)} → ${formatOpTime(start + cueDuration)}`,
        detail: `${cueDuration.toFixed(1)} s`,
        before: "—",
        after: `« ${text} »`,
      },
    ],
    credits: 0,
    nextDoc,
  };
}

function trackEnd(track: Track) {
  return track.clips.reduce((max, clip) => Math.max(max, clipEnd(clip)), 0);
}

function proposeAssemble(
  doc: EditorDoc,
  base: { id: string; command: string; title: string },
  options: AiProposalOptions,
): AiProposal {
  const { isEn } = options;
  const used = new Set(doc.tracks.flatMap((track) => track.clips.map((clip) => clip.assetId).filter(Boolean)));
  const unused = doc.assets.filter((asset) => !used.has(asset.id));
  if (unused.length === 0) {
    return {
      ...base,
      title: isEn ? "Nothing to assemble" : "Rien à assembler",
      scope: isEn ? "Media library" : "Médiathèque",
      ops: [],
      credits: 0,
      nextDoc: null,
      hint: isEn
        ? "Import media first, then ask to assemble the cut. Clips already on the timeline stay in place."
        : "Importe d’abord des médias, puis demande d’assembler le montage. Les plans déjà sur la timeline restent en place.",
    };
  }

  const nextTracks = doc.tracks.map((track) => ({ ...track, clips: [...track.clips] }));
  const ops: AiOp[] = [];
  for (const asset of unused) {
    const kind: Track["kind"] =
      asset.kind === "image" ? "image" : asset.kind === "audio" ? (asset.role === "music" ? "music" : "voice") : "video";
    const track = nextTracks.find((item) => item.kind === kind && !item.locked);
    if (!track) continue;
    const start = trackEnd(track);
    const clip = defaultClip({
      assetId: asset.id,
      start,
      inPoint: 0,
      outPoint: Math.max(0.4, asset.duration),
      volume: kind === "music" ? 0.28 : 1,
      loop: kind === "music",
    });
    track.clips.push(clip);
    ops.push({
      id: uid("op"),
      kind: "assemble",
      clipId: clip.id,
      label: asset.name,
      detail: `${asset.duration.toFixed(1)} s`,
      before: isEn ? "In library" : "Dans la médiathèque",
      after: `${track.name} · ${formatOpTime(start)}`,
    });
  }

  if (ops.length === 0) {
    return {
      ...base,
      title: isEn ? "No matching track" : "Aucune piste compatible",
      scope: isEn ? "Media library" : "Médiathèque",
      ops: [],
      credits: 0,
      nextDoc: null,
      hint: isEn ? "Unlock a matching track, then assemble again." : "Déverrouille une piste compatible, puis relance l’assemblage.",
    };
  }

  return {
    ...base,
    title: isEn ? "Assemble media" : "Assembler les médias",
    scope: isEn ? "Unused library media" : "Médias inutilisés de la médiathèque",
    ops,
    credits: 0,
    nextDoc: { ...doc, tracks: nextTracks },
    note: isEn
      ? "Each unused file is placed at the end of its matching track. You can still trim and move every clip."
      : "Chaque fichier inutilisé est placé à la fin de sa piste. Tu peux encore couper et déplacer chaque plan.",
  };
}

export function proposeAiOps(
  doc: EditorDoc,
  rawCommand: string,
  options: AiProposalOptions,
): AiProposal {
  const { isEn } = options;
  const command = rawCommand.trim();
  const base = {
    id: uid("ai"),
    command,
    title: isEn ? "No change proposed" : "Aucune modification proposée",
  };
  if (!command) {
    return {
      ...base,
      scope: isEn ? "No selection" : "Aucune sélection",
      ops: [],
      credits: 0,
      nextDoc: null,
      hint: isEn
        ? "Describe one simple edit. Nothing is applied until you click Apply."
        : "Décris une modification simple. Rien n’est appliqué avant « Appliquer ».",
    };
  }
  const text = normalize(command);

  // 0. Assemble unused library media onto the matching tracks.
  if (/(assemble|assembl|monte le|monter le|rough cut|premier montage|base cut|place(?:r)? (?:les )?medias|place(?:r)? (?:the )?media)/.test(text)) {
    return proposeAssemble(doc, base, options);
  }

  // 1. Trim silences — selection-scoped, audio only.
  if (/silence/.test(text) && /(coupe|coup|cut|retire|retir|supprime|enleve|remove|trim|redui|reduc)/.test(text)) {
    return proposeSilences(doc, base, options);
  }

  // 2. Add a single title / subtitle block.
  const titleWord = /(titre|title|\btexte\b|\btext\b)/.test(text);
  const addWord = /(ajoute|ajout|add|insere|insert|\bmet|\bmets|place|cree|create)/.test(text);
  const singleSubtitle =
    /(sous-titre|subtitle)/.test(text) && parseCommandTime(command) !== null && /[«"“']/.test(command);
  if ((titleWord && addWord) || singleSubtitle) {
    return proposeAddTitle(doc, command, rawCommand, base, options);
  }

  // 3. Transcribe / create subtitles on the subtitles track.
  if (/(transcri|sous-titre|subtitle)/.test(text)) {
    return proposeSubtitles(doc, base, options);
  }

  // 4. Move the selected clip to a timecode.
  if (/(deplace|deplacer|decale|decaler|move|repositionne|glisse)/.test(text)) {
    const time = parseCommandTime(command);
    return selectionProposal(doc, { ...base, title: isEn ? "Move clip" : "Déplacer le plan" }, options, (track, clip, name) => {
      if (time === null) {
        return {
          title: isEn ? "Move clip" : "Déplacer le plan",
          ops: [],
          nextDoc: doc,
          hint: isEn
            ? "Give a timecode, for example: “Move clip to 00:12.4”."
            : "Précise un timecode, par exemple : « Déplace le plan à 00:12.4 ».",
        };
      }
      const target = clampClipStart(time);
      if (Math.abs(target - clip.start) < 0.01) {
        return {
          title: isEn ? "Move clip" : "Déplacer le plan",
          ops: [],
          nextDoc: doc,
          hint: isEn ? "The clip is already at this timecode." : "Le plan est déjà à ce timecode.",
        };
      }
      const nextDoc = patchClip(doc, track.id, clip.id, { start: target });
      return {
        title: isEn ? "Move clip" : "Déplacer le plan",
        ops: [
          {
            id: uid("op"),
            kind: "move",
            clipId: clip.id,
            label: `${isEn ? "Position" : "Position"} · ${name}`,
            detail: `${target.toFixed(2)} s`,
            before: formatOpTime(clip.start),
            after: formatOpTime(target),
          },
        ],
        nextDoc,
        note: isEn
          ? "Only this clip moves. Other tracks and clips keep their timing."
          : "Seul ce plan se déplace. Les autres pistes et plans gardent leur timing.",
      };
    });
  }

  // 5. Shorten the selected clip by frames or seconds.
  if (/(raccourci|raccourcir|shorten|redui|reduire|reduce|retreci|shrink|trim)/.test(text)) {
    const framesMatch = text.match(/(\d+)\s*(?:image|images|frame|frames|img)\b/);
    const secondsMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(?:s\b|sec|secondes?|seconds?)/);
    return selectionProposal(doc, { ...base, title: isEn ? "Shorten clip" : "Raccourcir le plan" }, options, (track, clip) => {
      const title = isEn ? "Shorten clip" : "Raccourcir le plan";
      const delta = framesMatch ? Number(framesMatch[1]) / doc.fps : secondsMatch ? Number(secondsMatch[1].replace(",", ".")) : null;
      if (delta === null || !Number.isFinite(delta) || delta <= 0) {
        return {
          title,
          ops: [],
          nextDoc: doc,
          hint: isEn
            ? "Say by how much, for example: “Shorten this clip by 8 frames”."
            : "Indique de combien, par exemple : « Raccourcis ce plan de 8 images ».",
        };
      }
      const current = clipDuration(clip);
      const nextDuration = Math.max(0.2, current - delta);
      if (nextDuration >= current - 0.01) {
        return { title, ops: [], nextDoc: doc, hint: isEn ? "The clip is already at the minimum duration." : "Le plan est déjà à la durée minimale." };
      }
      const nextOut = clip.inPoint + nextDuration * Math.max(0.25, clip.speed);
      const nextDoc = patchClip(doc, track.id, clip.id, { outPoint: nextOut });
      return {
        title,
        ops: [
          {
            id: uid("op"),
            kind: "shorten",
            clipId: clip.id,
            label: isEn ? "Duration" : "Durée",
            detail: framesMatch ? `${framesMatch[1]} ${isEn ? "frames" : "images"}` : `−${delta.toFixed(2)} s`,
            before: `${current.toFixed(2)} s`,
            after: `${nextDuration.toFixed(2)} s`,
          },
        ],
        nextDoc,
        note: isEn
          ? `Trimmed by ${framesMatch ? `${framesMatch[1]} frames` : `${delta.toFixed(2)} s`} from the end of the clip.`
          : `Raccourci de ${framesMatch ? `${framesMatch[1]} images` : `${delta.toFixed(2)} s`} depuis la fin du plan.`,
      };
    });
  }

  // 6. Speed.
  if (/(vitesse|speed|ralenti|accelere|accelerate|slow)/.test(text)) {
    const valueMatch = text.match(/(?:vitesse|speed)\s*(?:a|à|x|=|:)?\s*(\d+(?:[.,]\d+)?)/) ?? text.match(/(\d+(?:[.,]\d+)?)\s*(?:x|×)/);
    return selectionProposal(doc, { ...base, title: isEn ? "Change speed" : "Modifier la vitesse" }, options, (track, clip) => {
      const title = isEn ? "Change speed" : "Modifier la vitesse";
      const value = valueMatch ? Number(valueMatch[1].replace(",", ".")) : null;
      if (value === null || !Number.isFinite(value) || value <= 0) {
        return { title, ops: [], nextDoc: doc, hint: isEn ? "Give a speed, for example: “Speed 1.5x”." : "Indique une vitesse, par exemple : « Vitesse x1,5 »." };
      }
      const speed = Math.min(4, Math.max(0.25, value));
      const nextDoc = patchClip(doc, track.id, clip.id, { speed });
      return {
        title,
        ops: [
          {
            id: uid("op"),
            kind: "speed",
            clipId: clip.id,
            label: isEn ? "Speed" : "Vitesse",
            detail: "",
            before: `${clip.speed.toFixed(2)}×`,
            after: `${speed.toFixed(2)}×`,
          },
        ],
        nextDoc,
      };
    });
  }

  // 7. Volume.
  if (/(volume|\bmuet\b|\bmute\b|coupe le son)/.test(text)) {
    const percentMatch = text.match(/volume\s*(?:a|à|=|:)?\s*(\d{1,3})\s*%/);
    const levelMatch = text.match(/volume\s*(?:a|à|=|:)?\s*(\d+(?:[.,]\d+)?)/);
    return selectionProposal(doc, { ...base, title: isEn ? "Change volume" : "Modifier le volume" }, options, (track, clip) => {
      const title = isEn ? "Change volume" : "Modifier le volume";
      if (track.kind === "subtitle") {
        return { title, ops: [], nextDoc: doc, hint: isEn ? "Volume only applies to audio, video and image clips." : "Le volume ne s’applique qu’aux plans audio, vidéo et image." };
      }
      let volume: number | null = null;
      if (/(\bmuet\b|\bmute\b|coupe le son)/.test(text)) volume = 0;
      else if (percentMatch) volume = Number(percentMatch[1]) / 100;
      else if (levelMatch) volume = Number(levelMatch[1].replace(",", "."));
      if (volume === null || !Number.isFinite(volume)) {
        return { title, ops: [], nextDoc: doc, hint: isEn ? "Give a level, for example: “Volume 50%”." : "Indique un niveau, par exemple : « Volume 50 % »." };
      }
      const clamped = Math.min(1.5, Math.max(0, volume));
      const nextDoc = patchClip(doc, track.id, clip.id, { volume: clamped });
      return {
        title,
        ops: [
          {
            id: uid("op"),
            kind: "volume",
            clipId: clip.id,
            label: isEn ? "Volume" : "Volume",
            detail: "",
            before: `${Math.round(clip.volume * 100)} %`,
            after: `${Math.round(clamped * 100)} %`,
          },
        ],
        nextDoc,
      };
    });
  }

  // 8. Delete the selected clip.
  if (/(supprime|supprimer|retire|retirer|enleve|enlever|delete|remove|efface)/.test(text)) {
    return selectionProposal(doc, { ...base, title: isEn ? "Delete clip" : "Supprimer le plan" }, options, (track, clip, name) => ({
      title: isEn ? "Delete clip" : "Supprimer le plan",
      ops: [
        {
          id: uid("op"),
          kind: "delete",
          clipId: clip.id,
          label: name,
          detail: `${clipDuration(clip).toFixed(2)} s`,
          before: `${formatOpTime(clip.start)} → ${formatOpTime(clipEnd(clip))}`,
          after: isEn ? "Removed from timeline" : "Retiré de la timeline",
        },
      ],
      nextDoc: {
        ...doc,
        tracks: doc.tracks.map((item) =>
          item.id === track.id ? { ...item, clips: item.clips.filter((entry) => entry.id !== clip.id) } : item,
        ),
      },
      note: isEn
        ? "Only the selected clip is removed. The media stays in the library."
        : "Seul le plan sélectionné est retiré. Le média reste dans la médiathèque.",
    }));
  }

  // 9. Split the selected clip at a timecode or the playhead.
  if (/(coupe|couper|split|decoupe|cut)/.test(text)) {
    const time = parseCommandTime(command) ?? options.playhead;
    return selectionProposal(doc, { ...base, title: isEn ? "Split clip" : "Couper le plan" }, options, (track, clip) => {
      const title = isEn ? "Split clip" : "Couper le plan";
      const parts = splitClip(clip, time);
      if (!parts) {
        return {
          title,
          ops: [],
          nextDoc: doc,
          hint: isEn
            ? "Place the playhead inside the selected clip, or give a timecode: “Split at 00:04”."
            : "Place la tête de lecture dans le plan sélectionné, ou précise un timecode : « Coupe à 00:04 ».",
        };
      }
      const nextDoc: EditorDoc = {
        ...doc,
        tracks: doc.tracks.map((item) =>
          item.id === track.id
            ? { ...item, clips: item.clips.flatMap((entry) => (entry.id === clip.id ? parts : [entry])) }
            : item,
        ),
      };
      return {
        title,
        ops: [
          {
            id: uid("op"),
            kind: "split",
            clipId: clip.id,
            label: `${isEn ? "Cut at" : "Coupe à"} ${formatOpTime(time)}`,
            detail: "",
            before: `${formatOpTime(clip.start)} → ${formatOpTime(clipEnd(clip))}`,
            after: `2 × ${isEn ? "clips" : "plans"} · ${clipDuration(parts[0]).toFixed(2)} s + ${clipDuration(parts[1]).toFixed(2)} s`,
          },
        ],
        nextDoc,
      };
    });
  }

  // 10. Paid server-side actions are never applied silently from the timeline.
  if (/(gener|produi|produis|produce|voice ?over|voix off|avatar|musique ia|ai music)/.test(text)) {
    return {
      ...base,
      title: isEn ? "Paid production — not applied here" : "Production payante — non appliquée ici",
      scope: isEn ? "Server production" : "Production serveur",
      ops: [],
      credits: 24,
      nextDoc: null,
      hint: isEn
        ? "This action runs in the production studio and uses credits (estimated: 24). Nothing is launched until you confirm it there."
        : "Cette action passe par le studio de production et consomme des crédits (estimation : 24). Rien n’est lancé avant ta confirmation là-bas.",
    };
  }

  // 11. Fallback: explain what the assistant can do, without touching the timeline.
  return {
    ...base,
    scope: isEn ? "No selection" : "Aucune sélection",
    ops: [],
    credits: 0,
    nextDoc: null,
    hint: isEn
      ? "I only run simple, predictable edits. Try: “Assemble the media”, “Create subtitles”, “Move clip to 00:04”, “Shorten this clip by 8 frames”, “Split at 00:04”, “Add a title at 00:02: “New title””, “Trim silences in the selection”."
      : "Je n’exécute que des modifications simples et prévisibles. Essaie : « Assemble les médias », « Créer les sous-titres », « Déplace le plan à 00:04 », « Raccourcis ce plan de 8 images », « Coupe à 00:04 », « Ajouter un titre à 00:02 : “Nouveau titre” », « Coupe les silences de la sélection ».",
  };
}

export function aiExampleCommands(isEn: boolean) {
  return isEn
    ? [
        "Assemble the media",
        "Create subtitles",
        "Add a title at 00:02: “New title”",
        "Move clip to 00:04",
        "Trim silences in the selection",
      ]
    : [
        "Assemble les médias",
        "Créer les sous-titres",
        "Ajouter un titre à 00:02 : « Nouveau titre »",
        "Déplacer le plan à 00:04",
        "Coupe les silences de la sélection",
      ];
}

/** Clone helper used when a proposal is applied to keep the preview immutable. */
export function cloneProposalDoc(proposal: AiProposal): EditorDoc | null {
  return proposal.nextDoc ? cloneDoc(proposal.nextDoc) : null;
}
