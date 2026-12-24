export const platforms = ["Reddit", "LinkedIn"];

export type Product = {
  user_id: string;
  name: string;
  description: string;
  audience: string;
  problem: string;
  keywords: string;
  competitors: string;
  url: string;
  platforms: string[];
};

export type Post = {
  platform: "Reddit" | "LinkedIn";
  source_url: string;
  published?: number;
  body: string;
};

export type Reply = Post & {
  id: string;
  rule_note: string;
  intent_score: number;
  reply: string;
  status: "pending" | "approved" | "rejected";
  posted: boolean;
  posting: boolean;
  published_at?: string;
  clicks?: number | null;
  engagement?: {
    likes: number | null;
    comments: number | null;
    views: number | null;
    replyLikes: number | null;
    replyComments: number | null;
  } | null;
  linkedin_state?: "queued" | "sending" | "posted" | "failed";
  comment_url?: string;
  delivery_note?: string;
};

export type Totals = {
  platform: string;
  pending: number;
  approved: number;
  rejected: number;
  posted: number;
};
