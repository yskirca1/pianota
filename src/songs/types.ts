export type Category = 'meme' | 'anime' | 'dizi-film' | 'klasik' | 'turk';

export const CATEGORY_LABELS: Record<Category, string> = {
  meme: 'Meme & Reels',
  anime: 'Anime',
  'dizi-film': 'Dizi & Film',
  klasik: 'Klasik',
  turk: 'Herkesin bildiği',
};

export type Hand = 'right' | 'left';
export type Hands = 'right' | 'left' | 'both';

export const HANDS_LABELS: Record<Hands, string> = {
  right: 'Sağ el',
  left: 'Sol el',
  both: 'İki el',
};

export type Song = {
  id: string;
  title: string;
  /** Other names people search for (e.g. the Turkish name); not shown. */
  aka?: string;
  composer?: string;
  category: Category;
  bpm: number;
  right: string;
  left?: string;
  /** The whole piece, when it is here too; `right`/`left` then hold the best-known part. */
  /** Written from memory, not checked against a source: may have wrong notes. */
  unverified?: boolean;
  full?: { right: string; left?: string; bpm?: number };
  /** `right`/`left` already hold the whole song (a short children's song): no separate full piece. */
  complete?: boolean;
};

/** Short = the best-known part (the default); full = the whole piece. */
export type Length = 'short' | 'full';

/** Dinlenme olay üretmez ama zamanı ilerletir. */
export type NoteEvent = { beat: number; beats: number; midi: number };
