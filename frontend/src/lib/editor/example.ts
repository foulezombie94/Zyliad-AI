import { defaultClip, emptyDoc, uid } from "@/lib/editor/defaults";
import type { EditorDoc, MediaAsset } from "@/lib/editor/types";

type Card = {
  eyebrow: string;
  title: string;
  caption: string;
  from: string;
  to: string;
};

function drawCard(card: Card, index: number): Promise<Blob | null> {
  if (typeof document === "undefined") return Promise.resolve(null);
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 1280;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  const gradient = ctx.createLinearGradient(0, 0, 720, 1280);
  gradient.addColorStop(0, card.from);
  gradient.addColorStop(1, card.to);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 720, 1280);
  // Soft coral halo
  const halo = ctx.createRadialGradient(560, 300, 10, 560, 300, 360);
  halo.addColorStop(0, "rgba(255, 107, 87, 0.55)");
  halo.addColorStop(1, "rgba(255, 107, 87, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 720, 1280);
  // Grid lines
  ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
  ctx.lineWidth = 2;
  for (let x = 60; x < 720; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 1280);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
  ctx.font = "600 26px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText(card.eyebrow.toUpperCase(), 64, 150);
  ctx.fillStyle = "#ff6b57";
  ctx.fillRect(64, 176, 72, 6);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 172px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText(String(index + 1).padStart(2, "0"), 56, 640);
  ctx.font = "700 62px system-ui, -apple-system, 'Segoe UI', sans-serif";
  const words = card.title.split(" ");
  let line = "";
  let y = 760;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > 590 && line) {
      ctx.fillText(line, 64, y);
      y += 76;
      line = word;
    } else {
      line = next;
    }
  }
  if (line) ctx.fillText(line, 64, y);
  ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
  ctx.font = "400 28px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText(card.caption, 64, 1180);
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), "image/png");
    } catch {
      resolve(null);
    }
  });
}

/** Guided example project: three generated title cards with matching subtitle cues. */
export async function buildExampleDoc(isEn: boolean): Promise<EditorDoc> {
  const doc = emptyDoc(isEn);
  doc.title = isEn ? "Guided example — Product launch" : "Exemple guidé — Lancement produit";
  doc.ratio = "9:16";
  doc.resolution = "1080p";
  doc.fps = 30;
  const cards: Card[] = [
    {
      eyebrow: isEn ? "Card 1 · Hook" : "Carte 1 · Accroche",
      title: isEn ? "Launch in three shots" : "Lancez en trois plans",
      caption: "00:00 — 00:04",
      from: "#132033",
      to: "#0b1220",
    },
    {
      eyebrow: isEn ? "Card 2 · Proof" : "Carte 2 · Preuve",
      title: isEn ? "Show the product in action" : "Montrez le produit en action",
      caption: "00:04 — 00:08",
      from: "#16263c",
      to: "#101a2b",
    },
    {
      eyebrow: isEn ? "Card 3 · Call to action" : "Carte 3 · Appel à l'action",
      title: isEn ? "Export and publish today" : "Exportez et publiez aujourd'hui",
      caption: "00:08 — 00:12",
      from: "#1a2136",
      to: "#0f1524",
    },
  ];
  const captions = isEn
    ? ["Launch in three shots.", "Show the product in action.", "Export and publish today."]
    : ["Lancez en trois plans.", "Montrez le produit en action.", "Exportez et publiez aujourd'hui."];

  for (let index = 0; index < cards.length; index += 1) {
    const blob = await drawCard(cards[index], index);
    if (!blob) continue;
    const url = URL.createObjectURL(blob);
    const asset: MediaAsset = {
      id: uid("asset"),
      kind: "image",
      role: "media",
      name: `${isEn ? "Example card" : "Carte exemple"} ${index + 1}.png`,
      url,
      duration: 4,
      mime: "image/png",
    };
    doc.assets.push(asset);
    const imageTrack = doc.tracks.find((track) => track.kind === "image");
    imageTrack?.clips.push(
      defaultClip({ assetId: asset.id, start: index * 4, inPoint: 0, outPoint: 4 }),
    );
    const subtitleTrack = doc.tracks.find((track) => track.kind === "subtitle");
    subtitleTrack?.clips.push(
      defaultClip({
        start: index * 4 + 0.35,
        inPoint: 0,
        outPoint: 3.3,
        text: captions[index],
      }),
    );
  }
  return doc;
}
