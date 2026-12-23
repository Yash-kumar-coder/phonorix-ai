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
};

export type Totals = {
  platform: string;
  pending: number;
  approved: number;
  rejected: number;
  posted: number;
};
