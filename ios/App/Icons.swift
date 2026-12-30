import SwiftUI

struct TwoLineMenuIcon: View {
    var color: Color = Palette.homeInk

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Capsule().fill(color).frame(width: 18, height: 1.7)
            Capsule().fill(color).frame(width: 12, height: 1.7)
        }
        .frame(width: 22, height: 22, alignment: .leading)
    }
}

struct BellIcon: View {
    var body: some View {
        Image(systemName: "bell")
            .font(.system(size: 18, weight: .regular))
            .foregroundStyle(Palette.homeInk)
    }
}

struct WaveformIcon: View {
    var color: Color = Palette.homeMuted

    var body: some View {
        HStack(alignment: .center, spacing: 2.2) {
            Capsule().fill(color).frame(width: 2.2, height: 8)
            Capsule().fill(color).frame(width: 2.2, height: 14)
            Capsule().fill(color).frame(width: 2.2, height: 10)
            Capsule().fill(color).frame(width: 2.2, height: 16)
            Capsule().fill(color).frame(width: 2.2, height: 7)
        }
        .frame(width: 22, height: 18)
    }
}

struct AutomationsIcon: View {
    var body: some View {
        ZStack {
            Image(systemName: "clock")
                .font(.system(size: 22, weight: .regular))
            Image(systemName: "person.fill")
                .font(.system(size: 8, weight: .semibold))
                .offset(x: 9, y: 8)
        }
        .foregroundStyle(Palette.sidebarInk)
        .frame(width: 28, height: 28)
    }
}

struct BotAvatar: View {
    let color: Color
    var size: CGFloat = 36

    var body: some View {
        ZStack {
            Circle()
                .fill(color)
            HStack(spacing: size * 0.16) {
                Capsule()
                    .fill(eyeColor)
                    .frame(width: size * 0.10, height: size * 0.28)
                    .rotationEffect(.degrees(18))
                Capsule()
                    .fill(eyeColor)
                    .frame(width: size * 0.10, height: size * 0.28)
                    .rotationEffect(.degrees(18))
            }
            .offset(y: -size * 0.02)
        }
        .frame(width: size, height: size)
    }

    private var eyeColor: Color {
        color == .white ? Color.black.opacity(0.82) : Color.black.opacity(0.55)
    }
}

struct VideoThumb: View {
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 6, style: .continuous)
                .fill(
                    LinearGradient(
                        colors: [
                            Color(red: 0.18, green: 0.42, blue: 0.86),
                            Color(red: 0.95, green: 0.55, blue: 0.22)
                        ],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    )
                )
            Image(systemName: "play.fill")
                .font(.system(size: 8, weight: .bold))
                .foregroundStyle(.white)
        }
        .frame(width: 22, height: 22)
    }
}
