import SwiftUI

struct ComposerView: View {
    @Binding var draft: String
    @Binding var modeLabel: String
    var onSpeak: () -> Void
    var onCreateVideos: () -> Void
    var onEditImage: () -> Void
    var onAttach: () -> Void
    var onMic: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 8) {
                chip(title: "Create Videos", leading: { VideoThumb() }, action: onCreateVideos)
                chip(title: "Edit Image", leading: {
                    Image(systemName: "photo")
                        .font(.system(size: 13, weight: .medium))
                        .foregroundStyle(Palette.homeMuted)
                }, action: onEditImage)
                Spacer(minLength: 4)
                Button(action: onMic) {
                    WaveformIcon()
                }
                .buttonStyle(.plain)
            }

            TextField("Ask Anything", text: $draft, axis: .vertical)
                .font(.system(size: 17, weight: .regular))
                .foregroundStyle(Palette.homeInk)
                .lineLimit(1...4)
                .tint(Palette.homeInk)

            HStack(spacing: 10) {
                Button(action: onAttach) {
                    Image(systemName: "paperclip")
                        .font(.system(size: 17, weight: .medium))
                        .foregroundStyle(Palette.homeInk)
                        .frame(width: 28, height: 28)
                }
                .buttonStyle(.plain)

                Button {
                    modeLabel = modeLabel == "Expert" ? "Fast" : "Expert"
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: "lightbulb")
                            .font(.system(size: 13, weight: .medium))
                        Text(modeLabel)
                            .font(.system(size: 15, weight: .medium))
                    }
                    .foregroundStyle(Palette.homeInk)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 7)
                    .background(Palette.expertFill, in: Capsule())
                }
                .buttonStyle(.plain)

                Spacer()

                Button(action: onMic) {
                    Image(systemName: "mic")
                        .font(.system(size: 17, weight: .medium))
                        .foregroundStyle(Palette.homeInk)
                        .frame(width: 28, height: 28)
                }
                .buttonStyle(.plain)

                Button(action: onSpeak) {
                    HStack(spacing: 6) {
                        WaveformIcon(color: .white)
                        Text("Speak")
                            .font(.system(size: 15, weight: .semibold))
                    }
                    .foregroundStyle(.white)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 9)
                    .background(Palette.speakFill, in: Capsule())
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 16)
        .padding(.top, 14)
        .padding(.bottom, 12)
        .background(
            RoundedRectangle(cornerRadius: 28, style: .continuous)
                .fill(Palette.composerFill)
                .shadow(color: Color.black.opacity(0.06), radius: 18, y: 6)
        )
    }

    private func chip<Leading: View>(title: String, leading: () -> Leading, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 8) {
                leading()
                Text(title)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundStyle(Palette.homeInk)
            }
            .padding(.leading, 8)
            .padding(.trailing, 12)
            .padding(.vertical, 8)
            .background(Palette.chipFill, in: Capsule())
            .overlay(Capsule().stroke(Palette.chipStroke, lineWidth: 1))
        }
        .buttonStyle(.plain)
    }
}
