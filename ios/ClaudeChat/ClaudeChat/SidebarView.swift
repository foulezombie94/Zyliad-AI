import SwiftUI

struct SidebarView: View {
    var onClose: () -> Void
    var onSelectTab: (ClaudeTab) -> Void
    var onNewChat: () -> Void
    var onSettings: () -> Void

    @State private var query = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            header
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    destinationSection
                    if !SidebarMockData.pinned.isEmpty {
                        recentsSection(title: "Pinned", items: SidebarMockData.pinned)
                    }
                    recentsSection(title: "Recents", items: filteredRecents)
                    projectsSection
                }
                .padding(.horizontal, 18)
                .padding(.top, 8)
                .padding(.bottom, 18)
            }
            bottomBar
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(ClaudeTheme.background)
    }

    private var header: some View {
        HStack(alignment: .center, spacing: 10) {
            ZyliadMark(size: 22)
                .frame(width: 22, height: 22)
            Text("Zyliad AI")
                .font(.system(size: 28, weight: .regular, design: .serif))
                .foregroundStyle(ClaudeTheme.greeting)
            Spacer()
            Button(action: onNewChat) {
                Image(systemName: "square.and.pencil")
                    .font(.system(size: 17, weight: .medium))
                    .foregroundStyle(ClaudeTheme.icon)
                    .frame(width: 36, height: 36)
                    .background(Circle().fill(Color.white.opacity(0.9)))
            }
            .buttonStyle(.plain)
            .accessibilityLabel("New chat")
        }
        .padding(.horizontal, 18)
        .padding(.top, 18)
        .padding(.bottom, 10)
    }

    private var destinationSection: some View {
        VStack(spacing: 2) {
            sidebarRow(icon: "bubble.left.and.bubble.right", title: "Chats") {
                onSelectTab(.chat)
            }
            sidebarRow(icon: "archivebox", title: "Projects") {
                onSelectTab(.projects)
            }
            sidebarRow(icon: "chevron.left.forwardslash.chevron.right", title: "Code") {
                onSelectTab(.code)
            }
            sidebarRow(icon: "square.on.square", title: "Artifacts") {
                onSelectTab(.artifacts)
            }
        }
    }

    private func recentsSection(title: String, items: [SidebarRecentChat]) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(ClaudeChrome.sidebarMuted)
                .padding(.horizontal, 8)

            ForEach(items) { chat in
                Button {
                    onSelectTab(.chat)
                } label: {
                    HStack {
                        Text(chat.title)
                            .font(.system(size: 16))
                            .foregroundStyle(ClaudeChrome.sidebarRow)
                            .lineLimit(1)
                        Spacer()
                        if chat.timestamp != "Pinned" {
                            Text(chat.timestamp)
                                .font(.system(size: 13))
                                .foregroundStyle(ClaudeChrome.sidebarMuted)
                        }
                    }
                    .padding(.horizontal, 8)
                    .padding(.vertical, 9)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
    }

    private var projectsSection: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Projects")
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(ClaudeChrome.sidebarMuted)
                .padding(.horizontal, 8)

            ForEach(SidebarMockData.projects) { project in
                Button {
                    onSelectTab(.projects)
                } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "archivebox")
                            .font(.system(size: 14, weight: .medium))
                            .foregroundStyle(ClaudeChrome.tabIcon)
                        Text(project.name)
                            .font(.system(size: 16))
                            .foregroundStyle(ClaudeChrome.sidebarRow)
                        Spacer()
                    }
                    .padding(.horizontal, 8)
                    .padding(.vertical, 9)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
    }

    private var bottomBar: some View {
        VStack(spacing: 12) {
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass")
                    .foregroundStyle(ClaudeChrome.sidebarMuted)
                TextField("Search", text: $query)
                    .font(.system(size: 16))
                    .textInputAutocapitalization(.never)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 11)
            .background(
                Capsule(style: .continuous)
                    .fill(Color.white.opacity(0.92))
            )

            HStack(spacing: 12) {
                Button(action: onClose) {
                    HStack(spacing: 12) {
                        Circle()
                            .fill(ClaudeTheme.spark.opacity(0.9))
                            .frame(width: 34, height: 34)
                            .overlay {
                                Text(String(SidebarMockData.profileName.prefix(1)))
                                    .font(.system(size: 15, weight: .semibold))
                                    .foregroundStyle(.white)
                            }
                        VStack(alignment: .leading, spacing: 1) {
                            Text(SupabaseSession.shared.displayName ?? SidebarMockData.profileName)
                                .font(.system(size: 16, weight: .medium))
                                .foregroundStyle(ClaudeChrome.sidebarRow)
                            Text(SupabaseSession.shared.isSignedIn ? "Zyliad AI" : SidebarMockData.profilePlan)
                                .font(.system(size: 13))
                                .foregroundStyle(ClaudeChrome.sidebarMuted)
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 4)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Profile")

                GlassCircleButton(
                    systemName: "gearshape",
                    accessibilityLabel: "Paramètres",
                    action: onSettings
                )
            }
        }
        .padding(.horizontal, 18)
        .padding(.top, 10)
        .padding(.bottom, 18)
        .background(ClaudeTheme.background)
    }

    private var filteredRecents: [SidebarRecentChat] {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return SidebarMockData.recents }
        return SidebarMockData.recents.filter { $0.title.localizedCaseInsensitiveContains(trimmed) }
    }

    private func sidebarRow(icon: String, title: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: icon)
                    .font(.system(size: 16, weight: .medium))
                    .foregroundStyle(ClaudeTheme.icon)
                    .frame(width: 22)
                Text(title)
                    .font(.system(size: 17))
                    .foregroundStyle(ClaudeChrome.sidebarRow)
                Spacer()
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 11)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

private struct ClaudeSparkMark: View {
    var body: some View {
        Canvas { context, size in
            let center = CGPoint(x: size.width / 2, y: size.height / 2)
            let rays = 12
            for index in 0..<rays {
                let angle = (Double(index) / Double(rays)) * .pi * 2 - .pi / 2
                var path = Path()
                path.move(to: center)
                path.addLine(to: CGPoint(
                    x: center.x + CGFloat(cos(angle)) * size.width * 0.46,
                    y: center.y + CGFloat(sin(angle)) * size.height * 0.46
                ))
                context.stroke(
                    path,
                    with: .color(ClaudeTheme.spark),
                    style: StrokeStyle(lineWidth: 1.7, lineCap: .round)
                )
            }
        }
        .accessibilityHidden(true)
    }
}
