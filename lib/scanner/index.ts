export const platforms = ["Reddit", "X", "LinkedIn"];
export const examples = ["Invoice tool", "Habit app", "AI video tool"];
const samples = [
  [
    "Any simple invoicing tools for freelancers?",
    "What do you use to chase late payments?",
    "Can anyone recommend an invoice tracker?",
  ],
  [
    "How do you stick to a daily habit?",
    "Any habit apps without streak pressure?",
    "What do you use to track weekly routines?",
  ],
  [
    "Any AI tools for editing product videos?",
    "How do you turn demos into short clips?",
    "Can anyone recommend an AI video editor?",
  ],
];
const advice = [
  [
    "Try setting a default due date and saving a template for repeat clients.",
    "A reminder just before the due date can save an awkward follow-up.",
    "I’d look for a dashboard that separates overdue invoices from upcoming ones.",
  ],
  [
    "Pair one tiny habit with something you already do, like making coffee.",
    "Try a weekly target so a missed day doesn’t erase your progress.",
    "Start with one weekly check-in and keep the routine short.",
  ],
  [
    "Try trimming pauses first, then add captions once the cut feels right.",
    "Pick one feature per clip and open with the result.",
    "Test caption accuracy on a short recording before you commit.",
  ],
];
export function scan(product: string) {
  const j = examples.indexOf(product);
  return platforms.map((platform, i) => ({
    platform,

    source: ["r/freelance", "@neha_builds", "Arjun Rao"][i],

    question:
      samples[j]?.[i] ??
      [
        "Any recommendations for this?",
        "Has anyone tried a tool like this?",
        "Can anyone suggest a solution?",
      ][i],
    context:
      j < 0
        ? product
        : [
            "I’m working solo and want to keep things simple.",
            "I’d love to hear what works for you.",
            "Our team is comparing options this week.",
          ][i],
    rule: [
      "No promotional links. Disclose your affiliation.",
      "Reply in context. No unsolicited DMs.",
      "Assisted mode only. Review and share manually.",
    ][i],
    reply:
      (advice[j]?.[i] ??
        [
          "Test the simplest option on one real task first.",
          "Check that you can export your data before committing.",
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
