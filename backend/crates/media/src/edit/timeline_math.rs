use super::types::{ExportClip, TimelineExport};
use std::path::Path;

pub(crate) fn clip_timeline_duration(clip: &ExportClip) -> f64 {
    let source = (clip.out_point - clip.in_point).max(0.1);
    source / clip.speed.clamp(0.25, 4.0)
}

pub(crate) fn timeline_duration(timeline: &TimelineExport) -> f64 {
    if timeline.duration > 0.1 {
        return timeline.duration;
    }
    let mut max: f64 = 0.0;
    for track in &timeline.tracks {
        for clip in &track.clips {
            max = max.max(clip.start + clip_timeline_duration(clip));
        }
    }
    max.max(0.2)
}

pub(crate) fn atempo_chain(speed: f64) -> Vec<f64> {
    let mut remaining = speed.clamp(0.25, 4.0);
    let mut chain = Vec::new();
    while remaining > 2.0 + f64::EPSILON {
        chain.push(2.0);
        remaining /= 2.0;
    }
    while remaining < 0.5 - f64::EPSILON {
        chain.push(0.5);
        remaining /= 0.5;
    }
    if (remaining - 1.0).abs() > 0.001 {
        chain.push(remaining);
    }
    chain
}

pub(crate) fn path_arg(path: &Path) -> String {
    path.to_string_lossy().to_string()
}

pub(crate) fn escape_filter_path(path: &Path) -> String {
    path.to_string_lossy()
        .replace('\\', "/")
        .replace(':', "\\:")
        .replace('\'', "\\'")
}
