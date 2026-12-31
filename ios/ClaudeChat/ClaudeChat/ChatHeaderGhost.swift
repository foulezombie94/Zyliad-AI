import SwiftUI

/// Claude incognito mark: rounded ghost outline with two eyes and a scalloped hem.
struct ChatHeaderGhostIcon: View {
    var size: CGFloat = 20
    var color: Color = ClaudeTheme.icon

    var body: some View {
        ZStack {
            ChatHeaderGhostShape()
                .stroke(color, style: StrokeStyle(lineWidth: size * 0.078, lineCap: .round, lineJoin: .round))
            HStack(spacing: size * 0.24) {
                Circle()
                    .fill(color)
                    .frame(width: size * 0.145, height: size * 0.145)
                Circle()
                    .fill(color)
                    .frame(width: size * 0.145, height: size * 0.145)
            }
            .offset(y: -size * 0.08)
        }
        .frame(width: size * 0.92, height: size)
        .accessibilityHidden(true)
    }
}

struct ChatHeaderGhostShape: Shape {
    func path(in rect: CGRect) -> Path {
        let insetX = rect.width * 0.06
        let insetY = rect.height * 0.04
        let body = rect.insetBy(dx: insetX, dy: insetY)
        let left = body.minX
        let right = body.maxX
        let top = body.minY
        let width = body.width
        let radius = width / 2
        let domeCenter = CGPoint(x: body.midX, y: top + radius)
        let hemY = body.maxY - width * 0.18
        let lobe = width / 3

        var path = Path()
        path.move(to: CGPoint(x: left, y: hemY))
        path.addLine(to: CGPoint(x: left, y: domeCenter.y))
        path.addArc(
            center: domeCenter,
            radius: radius,
            startAngle: .degrees(180),
            endAngle: .degrees(0),
            clockwise: false
        )
        path.addLine(to: CGPoint(x: right, y: hemY))

        // Three downward scallops, matching the iOS incognito ghost.
        path.addQuadCurve(
            to: CGPoint(x: right - lobe, y: hemY),
            control: CGPoint(x: right - lobe / 2, y: body.maxY)
        )
        path.addQuadCurve(
            to: CGPoint(x: left + lobe, y: hemY),
            control: CGPoint(x: body.midX, y: body.maxY)
        )
        path.addQuadCurve(
            to: CGPoint(x: left, y: hemY),
            control: CGPoint(x: left + lobe / 2, y: body.maxY)
        )
        path.closeSubpath()
        return path
    }
}
