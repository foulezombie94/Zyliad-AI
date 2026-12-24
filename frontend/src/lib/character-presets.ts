import type { ThemeId } from "@/lib/themes";

export type CharacterPreset = {
  id: string;
  theme: ThemeId;
  name: string;
  roleFr: string;
  roleEn: string;
  appearanceFr: string;
  appearanceEn: string;
  personalityFr: string;
  personalityEn: string;
};

export const CHARACTER_PRESETS: CharacterPreset[] = [
  {
    id: "fraisio",
    theme: "fruit",
    name: "Fraisio",
    roleFr: "Héros",
    roleEn: "Lead",
    appearanceFr: "Fraise anthropomorphe rouge vif, yeux expressifs, petite veste en jean.",
    appearanceEn: "Bright red anthropomorphic strawberry, expressive eyes, small denim jacket.",
    personalityFr: "Impulsif, loyal, toujours prêt à défendre ses amis.",
    personalityEn: "Impulsive, loyal, always ready to defend friends.",
  },
  {
    id: "banano",
    theme: "fruit",
    name: "Banano",
    roleFr: "Rival",
    roleEn: "Rival",
    appearanceFr: "Banane élégante, lunettes fines, costume crème.",
    appearanceEn: "Elegant banana, thin glasses, cream suit.",
    personalityFr: "Calculateur, charmeur, jaloux du succès des autres.",
    personalityEn: "Calculating, charming, jealous of other people's success.",
  },
  {
    id: "aiko",
    theme: "anime",
    name: "Aiko",
    roleFr: "Héroïne",
    roleEn: "Lead",
    appearanceFr: "Jeune femme anime, cheveux noirs courts, uniforme sombre, regard déterminé.",
    appearanceEn: "Anime young woman, short black hair, dark uniform, determined look.",
    personalityFr: "Courageuse, secrète, protège ceux qu'elle aime.",
    personalityEn: "Brave, secretive, protects the people she loves.",
  },
  {
    id: "mara",
    theme: "horror",
    name: "Mara",
    roleFr: "Témoin",
    roleEn: "Witness",
    appearanceFr: "Femme pâle, manteau long, lampe de poche, visage fatigué.",
    appearanceEn: "Pale woman, long coat, flashlight, tired face.",
    personalityFr: "Observatrice, nerveuse, refuse de fuir la vérité.",
    personalityEn: "Observant, nervous, refuses to run from the truth.",
  },
  {
    id: "nino",
    theme: "clay",
    name: "Nino",
    roleFr: "Héros",
    roleEn: "Lead",
    appearanceFr: "Petit personnage en pâte à modeler, pull orange, joues rondes.",
    appearanceEn: "Small clay character, orange sweater, round cheeks.",
    personalityFr: "Curieux, maladroit, invente des solutions absurdes.",
    personalityEn: "Curious, clumsy, invents absurd solutions.",
  },
  {
    id: "luna-fox",
    theme: "animals",
    name: "Luna",
    roleFr: "Guide",
    roleEn: "Guide",
    appearanceFr: "Renarde anthropomorphe, pelage roux, écharpe verte.",
    appearanceEn: "Anthropomorphic fox, russet fur, green scarf.",
    personalityFr: "Maligne, protectrice, connaît tous les chemins.",
    personalityEn: "Clever, protective, knows every path.",
  },
  {
    id: "noam",
    theme: "realistic",
    name: "Noam",
    roleFr: "Protagoniste",
    roleEn: "Protagonist",
    appearanceFr: "Homme trentenaire, manteau ciré, barbe courte, regard fatigué.",
    appearanceEn: "Man in his thirties, waxed coat, short beard, tired eyes.",
    personalityFr: "Réservé, loyal, porte un secret trop longtemps.",
    personalityEn: "Reserved, loyal, has carried a secret too long.",
  },
  {
    id: "pixel",
    theme: "objects",
    name: "Pixel",
    roleFr: "Sidekick",
    roleEn: "Sidekick",
    appearanceFr: "Téléphone personnifié, écran expressif, coque bleu nuit.",
    appearanceEn: "Personified phone, expressive screen, midnight blue case.",
    personalityFr: "Bavard, anxieux, veut toujours être utile.",
    personalityEn: "Talkative, anxious, always wants to be useful.",
  },
];
