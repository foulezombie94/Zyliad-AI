import SwiftUI

struct SidebarView: View {
    @Binding var query: String
    @Binding var selectedBotID: String
    @State private var searching = false
    var chats: [ChatItem]
    var onClose: () -> Void
    var onNewChat: () -> Void
    var onSelectChat: (ChatItem) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .center) {
                searchButton
                Spacer(minLength: 8)
                Button(action: onClose) {
                    Image(systemName: "xmark")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(Palette.sidebarInk)
                        .frame(width: 52, height: 52)
                        .overlay(Circle().stroke(Palette.sidebarStroke, lineWidth: 1))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Fermer le menu")
            }
            .padding(.top, 8)
            .padding(.horizontal, 18)

            VStack(alignment: .leading, spacing: 22) {
                navRow(icon: { AutomationsIcon() }, title: "Automatisations")
                navRow(icon: {
                    Image(systemName: "folder")
                        .font(.system(size: 22, weight: .regular))
                        .foregroundStyle(Palette.sidebarInk)
                        .frame(width: 28, height: 28)
                }, title: "Projets")
            }
            .padding(.top, 28)
            .padding(.horizontal, 22)

            VStack(spacing: 6) {
                ForEach(SampleData.bots) { bot in
                    botRow(bot)
                }
            }
            .padding(.top, 22)
            .padding(.horizontal, 12)

            ScrollView(showsIndicators: false) {
                VStack(alignment: .leading, spacing: 22) {
                    ForEach(filteredChats) { chat in
                        Button {
                            onSelectChat(chat)
                        } label: {
                            Text(chat.title)
                                .font(.system(size: 20, weight: .regular))
                                .foregroundStyle(Palette.sidebarInk)
                                .lineLimit(1)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, 22)
                .padding(.top, 26)
                .padding(.bottom, 120)
            }

            Spacer(minLength: 0)
        }
        .safeAreaInset(edge: .bottom) {
            bottomBar
        }
        .background(Palette.sidebarBackground.ignoresSafeArea())
    }

    private var filteredChats: [ChatItem] {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return chats }
        return chats.filter { $0.title.localizedCaseInsensitiveContains(trimmed) }
    }

    private var searchButton: some View {
        HStack(spacing: 12) {
            Button {
                searching.toggle()
                if !searching { query = "" }
            } label: {
                Image(systemName: "magnifyingglass")
                    .font(.system(size: 20, weight: .medium))
                    .foregroundStyle(Palette.sidebarInk)
                    .frame(width: 52, height: 52)
                    .overlay(Circle().stroke(Palette.sidebarStroke, lineWidth: 1))
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Rechercher")

            if searching {
                TextField("Rechercher", text: $query)
                    .font(.system(size: 17))
                    .foregroundStyle(Palette.sidebarInk)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 12)
                    .background(Palette.sidebarSelected, in: Capsule())
            }
        }
    }

    private func navRow<Icon: View>(icon: () -> Icon, title: String) -> some View {
        HStack(spacing: 14) {
            icon()
            Text(title)
                .font(.system(size: 22, weight: .regular))
                .foregroundStyle(Palette.sidebarInk)
            Spacer()
        }
    }

    private func botRow(_ bot: BotItem) -> some View {
        Button {
            selectedBotID = bot.id
        } label: {
            HStack(spacing: 14) {
                BotAvatar(color: bot.color, size: 38)
                Text(bot.name)
                    .font(.system(size: 22, weight: .regular))
                    .foregroundStyle(Palette.sidebarInk)
                Spacer()
                if bot.starred {
                    Image(systemName: "star.fill")
                        .font(.system(size: 14))
                        .foregroundStyle(Color.white.opacity(0.28))
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 10)
            .background(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .fill(selectedBotID == bot.id ? Palette.sidebarSelected : Color.clear)
            )
        }
        .buttonStyle(.plain)
    }

    private var bottomBar: some View {
        HStack(spacing: 12) {
            Circle()
                .fill(
                    LinearGradient(
                        colors: [Color(red: 0.35, green: 0.55, blue: 0.95), Color(red: 0.95, green: 0.55, blue: 0.35)],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    )
                )
                .frame(width: 42, height: 42)
                .overlay(Circle().stroke(Color.white.opacity(0.12), lineWidth: 1))

            Button(action: onNewChat) {
                Image(systemName: "plus")
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(Palette.sidebarInk)
                    .frame(width: 42, height: 42)
                    .overlay(Circle().stroke(Palette.sidebarStroke, lineWidth: 1))
            }
            .buttonStyle(.plain)

            Spacer()

            Button(action: onNewChat) {
                HStack(spacing: 8) {
                    Image(systemName: "square.and.pencil")
                        .font(.system(size: 16, weight: .semibold))
                    Text("Chat")
                        .font(.system(size: 17, weight: .semibold))
                }
                .foregroundStyle(.black)
                .padding(.horizontal, 22)
                .padding(.vertical, 12)
                .background(Palette.chatButton, in: Capsule())
            }
            .buttonStyle(.plain)
        }
        .padding(.horizontal, 18)
        .padding(.top, 10)
        .padding(.bottom, 8)
        .background(
            LinearGradient(
                colors: [Palette.sidebarBackground.opacity(0), Palette.sidebarBackground],
                startPoint: .top,
                endPoint: .bottom
            )
        )
    }
}
