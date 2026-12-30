import SwiftUI

struct HomeView: View {
    @Binding var tab: AppTab
    @Binding var draft: String
    @Binding var modeLabel: String
    var onMenu: () -> Void
    var onBell: () -> Void
    var onSpeak: () -> Void
    var onCreateVideos: () -> Void
    var onEditImage: () -> Void

    var body: some View {
        VStack(spacing: 0) {
            header
            Spacer()
            if tab == .imagine {
                imagineEmpty
                Spacer()
            }
            ComposerView(
                draft: $draft,
                modeLabel: $modeLabel,
                onSpeak: onSpeak,
                onCreateVideos: onCreateVideos,
                onEditImage: onEditImage,
                onAttach: {},
                onMic: {}
            )
            .padding(.horizontal, 12)
            .padding(.bottom, 10)
        }
        .background(Palette.homeBackground.ignoresSafeArea())
    }

    private var header: some View {
        HStack {
            Button(action: onMenu) {
                TwoLineMenuIcon()
                    .frame(width: 36, height: 36, alignment: .leading)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Menu")

            Spacer()

            HStack(spacing: 18) {
                tabButton(.ask)
                tabButton(.imagine)
            }

            Spacer()

            Button(action: onBell) {
                BellIcon()
                    .frame(width: 36, height: 36, alignment: .trailing)
            }
            .buttonStyle(.plain)
        }
        .padding(.horizontal, 18)
        .padding(.top, 6)
    }

    private func tabButton(_ value: AppTab) -> some View {
        Button {
            tab = value
        } label: {
            Text(value.rawValue)
                .font(.system(size: 17, weight: tab == value ? .semibold : .regular))
                .foregroundStyle(tab == value ? Palette.homeInk : Palette.homeMuted)
        }
        .buttonStyle(.plain)
    }

    private var imagineEmpty: some View {
        VStack(spacing: 10) {
            Image(systemName: "photo.on.rectangle.angled")
                .font(.system(size: 34, weight: .light))
                .foregroundStyle(Palette.homeMuted)
            Text("Imagine")
                .font(.system(size: 20, weight: .semibold))
                .foregroundStyle(Palette.homeInk)
            Text("Describe an image or a short video.")
                .font(.system(size: 15))
                .foregroundStyle(Palette.homeMuted)
        }
    }
}
