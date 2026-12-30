# Ask — interface iOS

Application SwiftUI qui reprend la mise en page des captures fournies : accueil Ask / Imagine, compositeur, et menu latéral.

Le logo Grok n’est pas reproduit. Le centre de l’accueil reste vide.

## Lancer

```bash
cd ios
xcodegen generate
open Ask.xcodeproj
```

Puis lancer le schéma `Ask` sur un simulateur iPhone.

Le menu s’ouvre avec l’icône en haut à gauche. Il se ferme avec le bouton X, un toucher sur la bande de droite, ou un balayage vers la gauche.

La recherche en haut du menu suit la documentation Liquid Glass d’Apple : `safeAreaBar`, `GlassEffectContainer`, `.buttonStyle(.glass)` et `glassEffect(.regular.interactive())`.
