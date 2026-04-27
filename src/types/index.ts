export interface ClothingItem {
  id: string;
  userId: string;
  name: string;
  category: 'top' | 'bottom' | 'shoes' | 'outerwear' | 'accessory';
  imageUrl: string;
  color?: string;
  tags: string[];
  weatherSuitability: string[]; // e.g., ['sunny', 'rainy', 'cold', 'hot']
  lastWornAt?: string;
  createdAt: string;
}

export interface WornRecord {
  id: string;
  userId: string;
  date: string;
  itemIds: string[];
  selfieUrl?: string;
  weather?: {
    temp: number;
    condition: string;
    location: string;
  };
  createdAt: string;
}

export interface UserProfile {
  id: string;
  email: string;
  name?: string;
  avatarUrl?: string;
  stylePreference?: 'unisex' | 'male' | 'female';
  createdAt: string;
}

export interface OutfitSuggestion {
  items: ClothingItem[];
  reason: string;
  visualizedUrl?: string;
}
