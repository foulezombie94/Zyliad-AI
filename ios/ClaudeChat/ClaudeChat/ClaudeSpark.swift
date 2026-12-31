import SwiftUI

struct ZyliadMark: View {
    var size: CGFloat = 32

    var body: some View {
        Text("Z")
            .font(.system(size: size * 0.72, weight: .regular, design: .serif))
            .foregroundStyle(ClaudeTheme.spark)
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

/// Brand spark path kept for layout previews.
struct ClaudeSparkShape: Shape {
    func path(in rect: CGRect) -> Path {
        let parsed = SVGPathParser.path(from: Self.pathData)
        let scale = min(rect.width, rect.height) / 24
        let dx = rect.midX - 12 * scale
        let dy = rect.midY - 12 * scale
        let transform = CGAffineTransform(translationX: dx, y: dy).scaledBy(x: scale, y: scale)
        return parsed.applying(transform)
    }

    // Simple Icons / Anthropic Claude spark, viewBox 0 0 24 24.
    private static let pathData =
        "m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z"
}

struct ClaudeSparkView: View {
    var size: CGFloat = 32

    var body: some View {
        ClaudeSparkShape()
            .fill(ClaudeTheme.spark)
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

/// Compact SVG path parser covering the commands used by the Claude spark.
private enum SVGPathParser {
    static func path(from data: String) -> Path {
        var path = Path()
        var chars = Array(data)
        var i = 0
        var cx: CGFloat = 0
        var cy: CGFloat = 0
        var startX: CGFloat = 0
        var startY: CGFloat = 0
        var lastCommand: Character = "M"
        var lastCX: CGFloat = 0
        var lastCY: CGFloat = 0
        var lastQX: CGFloat = 0
        var lastQY: CGFloat = 0

        func skip() {
            while i < chars.count, chars[i] == " " || chars[i] == "," || chars[i] == "\n" || chars[i] == "\t" {
                i += 1
            }
        }

        func nextNumber() -> CGFloat? {
            skip()
            guard i < chars.count else { return nil }
            let start = i
            if chars[i] == "+" || chars[i] == "-" { i += 1 }
            var sawDigit = false
            while i < chars.count, chars[i].isNumber {
                sawDigit = true
                i += 1
            }
            if i < chars.count, chars[i] == "." {
                i += 1
                while i < chars.count, chars[i].isNumber {
                    sawDigit = true
                    i += 1
                }
            }
            guard sawDigit else {
                i = start
                return nil
            }
            return CGFloat(Double(String(chars[start..<i])) ?? 0)
        }

        func nextFlag() -> Bool? {
            skip()
            guard i < chars.count else { return nil }
            if chars[i] == "0" {
                i += 1
                return false
            }
            if chars[i] == "1" {
                i += 1
                return true
            }
            return nextNumber().map { $0 != 0 }
        }

        while true {
            skip()
            guard i < chars.count else { break }

            let command: Character
            if chars[i].isLetter {
                command = chars[i]
                i += 1
            } else {
                command = implicitCommand(after: lastCommand)
            }

            switch command {
            case "M", "m":
                guard let x = nextNumber(), let y = nextNumber() else { return path }
                if command == "m" {
                    cx += x
                    cy += y
                } else {
                    cx = x
                    cy = y
                }
                path.move(to: CGPoint(x: cx, y: cy))
                startX = cx
                startY = cy
                lastCommand = command == "m" ? "l" : "L"
            case "L", "l":
                guard let x = nextNumber(), let y = nextNumber() else { return path }
                if command == "l" {
                    cx += x
                    cy += y
                } else {
                    cx = x
                    cy = y
                }
                path.addLine(to: CGPoint(x: cx, y: cy))
                lastCommand = command
            case "H", "h":
                guard let x = nextNumber() else { return path }
                cx = command == "h" ? cx + x : x
                path.addLine(to: CGPoint(x: cx, y: cy))
                lastCommand = command
            case "V", "v":
                guard let y = nextNumber() else { return path }
                cy = command == "v" ? cy + y : y
                path.addLine(to: CGPoint(x: cx, y: cy))
                lastCommand = command
            case "C", "c":
                guard
                    let x1 = nextNumber(), let y1 = nextNumber(),
                    let x2 = nextNumber(), let y2 = nextNumber(),
                    let x = nextNumber(), let y = nextNumber()
                else { return path }
                let c1: CGPoint
                let c2: CGPoint
                let end: CGPoint
                if command == "c" {
                    c1 = CGPoint(x: cx + x1, y: cy + y1)
                    c2 = CGPoint(x: cx + x2, y: cy + y2)
                    end = CGPoint(x: cx + x, y: cy + y)
                } else {
                    c1 = CGPoint(x: x1, y: y1)
                    c2 = CGPoint(x: x2, y: y2)
                    end = CGPoint(x: x, y: y)
                }
                path.addCurve(to: end, control1: c1, control2: c2)
                lastCX = c2.x
                lastCY = c2.y
                cx = end.x
                cy = end.y
                lastCommand = command
            case "S", "s":
                guard
                    let x2 = nextNumber(), let y2 = nextNumber(),
                    let x = nextNumber(), let y = nextNumber()
                else { return path }
                let reflected = reflectedControl(lastCommand: lastCommand, cx: cx, cy: cy, lastCX: lastCX, lastCY: lastCY)
                let c2: CGPoint
                let end: CGPoint
                if command == "s" {
                    c2 = CGPoint(x: cx + x2, y: cy + y2)
                    end = CGPoint(x: cx + x, y: cy + y)
                } else {
                    c2 = CGPoint(x: x2, y: y2)
                    end = CGPoint(x: x, y: y)
                }
                path.addCurve(to: end, control1: reflected, control2: c2)
                lastCX = c2.x
                lastCY = c2.y
                cx = end.x
                cy = end.y
                lastCommand = command
            case "Q", "q":
                guard
                    let x1 = nextNumber(), let y1 = nextNumber(),
                    let x = nextNumber(), let y = nextNumber()
                else { return path }
                let control: CGPoint
                let end: CGPoint
                if command == "q" {
                    control = CGPoint(x: cx + x1, y: cy + y1)
                    end = CGPoint(x: cx + x, y: cy + y)
                } else {
                    control = CGPoint(x: x1, y: y1)
                    end = CGPoint(x: x, y: y)
                }
                path.addQuadCurve(to: end, control: control)
                lastQX = control.x
                lastQY = control.y
                cx = end.x
                cy = end.y
                lastCommand = command
            case "T", "t":
                guard let x = nextNumber(), let y = nextNumber() else { return path }
                let control = reflectedQuad(lastCommand: lastCommand, cx: cx, cy: cy, lastQX: lastQX, lastQY: lastQY)
                let end = command == "t" ? CGPoint(x: cx + x, y: cy + y) : CGPoint(x: x, y: y)
                path.addQuadCurve(to: end, control: control)
                lastQX = control.x
                lastQY = control.y
                cx = end.x
                cy = end.y
                lastCommand = command
            case "A", "a":
                guard
                    let rx = nextNumber(), let ry = nextNumber(),
                    let rotation = nextNumber(),
                    let large = nextFlag(),
                    let sweep = nextFlag(),
                    let x = nextNumber(), let y = nextNumber()
                else { return path }
                let end = command == "a" ? CGPoint(x: cx + x, y: cy + y) : CGPoint(x: x, y: y)
                addArc(
                    to: &path,
                    from: CGPoint(x: cx, y: cy),
                    to: end,
                    rx: rx,
                    ry: ry,
                    rotation: rotation,
                    largeArc: large,
                    sweep: sweep
                )
                cx = end.x
                cy = end.y
                lastCommand = command
            case "Z", "z":
                path.closeSubpath()
                cx = startX
                cy = startY
                lastCommand = command
            default:
                return path
            }
        }

        return path
    }

    private static func implicitCommand(after command: Character) -> Character {
        switch command {
        case "M": return "L"
        case "m": return "l"
        default: return command
        }
    }

    private static func reflectedControl(
        lastCommand: Character,
        cx: CGFloat,
        cy: CGFloat,
        lastCX: CGFloat,
        lastCY: CGFloat
    ) -> CGPoint {
        switch lastCommand {
        case "C", "c", "S", "s":
            return CGPoint(x: 2 * cx - lastCX, y: 2 * cy - lastCY)
        default:
            return CGPoint(x: cx, y: cy)
        }
    }

    private static func reflectedQuad(
        lastCommand: Character,
        cx: CGFloat,
        cy: CGFloat,
        lastQX: CGFloat,
        lastQY: CGFloat
    ) -> CGPoint {
        switch lastCommand {
        case "Q", "q", "T", "t":
            return CGPoint(x: 2 * cx - lastQX, y: 2 * cy - lastQY)
        default:
            return CGPoint(x: cx, y: cy)
        }
    }

    private static func addArc(
        to path: inout Path,
        from start: CGPoint,
        to end: CGPoint,
        rx: CGFloat,
        ry: CGFloat,
        rotation: CGFloat,
        largeArc: Bool,
        sweep: Bool
    ) {
        // Degenerate radii collapse to a line, matching the SVG spec.
        if rx == 0 || ry == 0 {
            path.addLine(to: end)
            return
        }

        var rx = abs(rx)
        var ry = abs(ry)
        let phi = rotation * .pi / 180
        let cosPhi = cos(phi)
        let sinPhi = sin(phi)

        let dx = (start.x - end.x) / 2
        let dy = (start.y - end.y) / 2
        let x1 = cosPhi * dx + sinPhi * dy
        let y1 = -sinPhi * dx + cosPhi * dy

        let lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
        if lambda > 1 {
            let scale = sqrt(lambda)
            rx *= scale
            ry *= scale
        }

        let rxSq = rx * rx
        let rySq = ry * ry
        let x1Sq = x1 * x1
        let y1Sq = y1 * y1
        var numerator = rxSq * rySq - rxSq * y1Sq - rySq * x1Sq
        let denominator = rxSq * y1Sq + rySq * x1Sq
        if numerator < 0 { numerator = 0 }
        let sign: CGFloat = largeArc == sweep ? -1 : 1
        let coef = denominator == 0 ? 0 : sign * sqrt(numerator / denominator)
        let cx1 = coef * (rx * y1) / ry
        let cy1 = coef * -(ry * x1) / rx

        let centerX = cosPhi * cx1 - sinPhi * cy1 + (start.x + end.x) / 2
        let centerY = sinPhi * cx1 + cosPhi * cy1 + (start.y + end.y) / 2

        func angle(_ ux: CGFloat, _ uy: CGFloat, _ vx: CGFloat, _ vy: CGFloat) -> CGFloat {
            let dot = ux * vx + uy * vy
            let len = sqrt(ux * ux + uy * uy) * sqrt(vx * vx + vy * vy)
            var value = acos(max(-1, min(1, dot / len)))
            if ux * vy - uy * vx < 0 { value = -value }
            return value
        }

        let theta1 = angle(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry)
        var delta = angle((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry)
        if !sweep, delta > 0 { delta -= 2 * .pi }
        if sweep, delta < 0 { delta += 2 * .pi }

        let segments = max(1, Int(ceil(abs(delta) / (.pi / 2))))
        let deltaSegment = delta / CGFloat(segments)
        var theta = theta1

        for _ in 0..<segments {
            let next = theta + deltaSegment
            let alpha = 4 / 3 * tan((next - theta) / 4)
            let cosTheta = cos(theta)
            let sinTheta = sin(theta)
            let cosNext = cos(next)
            let sinNext = sin(next)

            let p1 = CGPoint(
                x: centerX + rx * cosPhi * cosTheta - ry * sinPhi * sinTheta,
                y: centerY + rx * sinPhi * cosTheta + ry * cosPhi * sinTheta
            )
            let p2 = CGPoint(
                x: centerX + rx * cosPhi * cosNext - ry * sinPhi * sinNext,
                y: centerY + rx * sinPhi * cosNext + ry * cosPhi * sinNext
            )
            let c1 = CGPoint(
                x: p1.x + alpha * (-rx * cosPhi * sinTheta - ry * sinPhi * cosTheta),
                y: p1.y + alpha * (-rx * sinPhi * sinTheta + ry * cosPhi * cosTheta)
            )
            let c2 = CGPoint(
                x: p2.x - alpha * (-rx * cosPhi * sinNext - ry * sinPhi * cosNext),
                y: p2.y - alpha * (-rx * sinPhi * sinNext + ry * cosPhi * cosNext)
            )
            path.addCurve(to: p2, control1: c1, control2: c2)
            theta = next
        }
    }
}
