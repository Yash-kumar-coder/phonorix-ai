export const platforms = ["Reddit", "LinkedIn"];
export const examples = ["Invoice tool", "Habit app", "AI video tool"];
const samples = [
  [
    "Any simple invoicing tools for freelancers?",
    "Can anyone recommend an invoice tracker?",
  ],
  [
    "How do you stick to a daily habit?",
    "What do you use to track weekly routines?",
  ],
  [
    "Any AI tools for editing product videos?",
    "Can anyone recommend an AI video editor?",
  ],
];
const advice = [
  [
    "Try setting a default due date and saving a template for repeat clients.",
    "I’d look for a dashboard that separates overdue invoices from upcoming ones.",
  ],
  [
    "Pair one tiny habit with something you already do, like making coffee.",
    "Start with one weekly check-in and keep the routine short.",
  ],
  [
    "Try trimming pauses first, then add captions once the cut feels right.",
    "Test caption accuracy on a short recording before you commit.",
  ],
];
export function scan(product: string) {
  const j = examples.indexOf(product);
  return platforms.map((platform, i) => ({
    platform,

    source: ["r/freelance", "Arjun Rao"][i],

    question:
      samples[j]?.[i] ??
      ["Any recommendations for this?", "Can anyone suggest a solution?"][i],
    context:
      j < 0
        ? product
        : [
            "I’m working solo and want to keep things simple.",
            "Our team is comparing options this week.",
          ][i],
    rule: [
      "No promotional links. Disclose your affiliation.",
      "Assisted mode only. Review and share manually.",
    ][i],
    reply:
      (advice[j]?.[i] ??
        [
          "Test the simplest option on one real task first.",
          "Try a small pilot with your team before rolling it out.",
        ][i]) +
      " " +
      (j < 0
        ? "I’m working on something similar. Happy to share my approach."
        : "I’m building " +
          ["an invoice tool", "a habit app", "an AI video tool"][j] +
          " for this."),
  }));
}
