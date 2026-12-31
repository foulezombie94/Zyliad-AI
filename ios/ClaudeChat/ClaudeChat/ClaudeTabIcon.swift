import SwiftUI

struct ClaudeTabIcon: View {
    let tab: ClaudeTab
    var selected: Bool = false

    var body: some View {
        Group {
            switch tab {
            case .chat:
                ClaudeChatTabIcon(selected: selected)
            case .projects:
                ClaudeProjectsTabIcon()
            case .code:
                ClaudeCodeTabIcon()
            case .artifacts:
                ClaudeArtifactsTabIcon()
            }
        }
        .foregroundStyle(selected ? ClaudeChrome.tabIconSelected : ClaudeChrome.tabIcon)
        .frame(width: 26, height: 26)
        .accessibilityHidden(true)
    }
}

private struct ClaudeChatTabIcon: View {
    var selected: Bool = false

    var body: some View {
        let knockout = selected ? ClaudeChrome.tabPill : ClaudeTheme.background
        ZStack {
            ClaudeSpeechBubble(tail: .leading)
                .frame(width: 15.2, height: 13.8)
                .offset(x: -4.6, y: -2.8)
            ClaudeSpeechBubble(tail: .trailing)
                .frame(width: 13.6, height: 12.4)
                .overlay {
                    ClaudeSpeechBubble(tail: .trailing)
                        .stroke(knockout, lineWidth: 1.6)
                }
                .offset(x: 5.0, y: 3.6)
        }
    }
}

private struct ClaudeSpeechBubble: Shape {
    enum Tail {
        case leading
        case trailing
    }

    var tail: Tail

    func path(in rect: CGRect) -> Path {
        let bodyHeight = rect.height * 0.76
        let radius = min(rect.width, bodyHeight) * 0.46
        var path = Path(
            roundedRect: CGRect(x: rect.minX, y: rect.minY, width: rect.width, height: bodyHeight),
            cornerRadius: radius
        )

        var tailPath = Path()
        switch tail {
        case .leading:
            tailPath.move(to: CGPoint(x: rect.minX + rect.width * 0.28, y: rect.minY + bodyHeight * 0.72))
            tailPath.addQuadCurve(
                to: CGPoint(x: rect.minX + rect.width * 0.10, y: rect.maxY),
                control: CGPoint(x: rect.minX + rect.width * 0.16, y: rect.minY + bodyHeight * 0.92)
            )
            tailPath.addQuadCurve(
                to: CGPoint(x: rect.minX + rect.width * 0.46, y: rect.minY + bodyHeight * 0.78),
                control: CGPoint(x: rect.minX + rect.width * 0.30, y: rect.minY + bodyHeight * 0.96)
            )
        case .trailing:
            tailPath.move(to: CGPoint(x: rect.maxX - rect.width * 0.28, y: rect.minY + bodyHeight * 0.72))
            tailPath.addQuadCurve(
                to: CGPoint(x: rect.maxX - rect.width * 0.10, y: rect.maxY),
                control: CGPoint(x: rect.maxX - rect.width * 0.16, y: rect.minY + bodyHeight * 0.92)
            )
            tailPath.addQuadCurve(
                to: CGPoint(x: rect.maxX - rect.width * 0.46, y: rect.minY + bodyHeight * 0.78),
                control: CGPoint(x: rect.maxX - rect.width * 0.30, y: rect.minY + bodyHeight * 0.96)
            )
        }
        tailPath.closeSubpath()
        path.addPath(tailPath)
        return path
    }
}

private struct ClaudeProjectsTabIcon: View {
    var body: some View {
        VStack(spacing: 1.4) {
            RoundedRectangle(cornerRadius: 1.6, style: .continuous)
                .frame(width: 13.5, height: 3.4)
            UnevenRoundedRectangle(
                topLeadingRadius: 2.2,
                bottomLeadingRadius: 3.4,
                bottomTrailingRadius: 3.4,
                topTrailingRadius: 2.2,
                style: .continuous
            )
            .frame(width: 18.5, height: 13.2)
        }
    }
}

private struct ClaudeCodeTabIcon: View {
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 6.2, style: .continuous)
            ClaudeCodeGlyph()
                .stroke(ClaudeTheme.background, style: StrokeStyle(lineWidth: 1.7, lineCap: .round, lineJoin: .round))
                .padding(6.2)
        }
        .frame(width: 22, height: 22)
    }
}

private struct ClaudeCodeGlyph: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        let midY = rect.midY
        let insetX = rect.width * 0.08

        path.move(to: CGPoint(x: rect.minX + rect.width * 0.30, y: rect.minY + rect.height * 0.18))
        path.addLine(to: CGPoint(x: rect.minX + insetX, y: midY))
        path.addLine(to: CGPoint(x: rect.minX + rect.width * 0.30, y: rect.maxY - rect.height * 0.18))

        path.move(to: CGPoint(x: rect.midX + rect.width * 0.08, y: rect.minY + rect.height * 0.12))
        path.addLine(to: CGPoint(x: rect.midX - rect.width * 0.08, y: rect.maxY - rect.height * 0.12))

        path.move(to: CGPoint(x: rect.maxX - rect.width * 0.30, y: rect.minY + rect.height * 0.18))
        path.addLine(to: CGPoint(x: rect.maxX - insetX, y: midY))
        path.addLine(to: CGPoint(x: rect.maxX - rect.width * 0.30, y: rect.maxY - rect.height * 0.18))
        return path
    }
}

private struct ClaudeArtifactsTabIcon: View {
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 4.6, style: .continuous)
                .frame(width: 13.8, height: 16.2)
                .offset(x: 4.6, y: -3.6)
            RoundedRectangle(cornerRadius: 4.6, style: .continuous)
                .frame(width: 13.8, height: 16.2)
                .offset(x: -3.8, y: 3.0)
        }
    }
}
