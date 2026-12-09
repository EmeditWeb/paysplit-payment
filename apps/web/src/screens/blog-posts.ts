export const blogPosts = [
  {
    slug: "plan-your-first-payday-split",
    topic: "Getting started",
    title: "Plan your first payday split",
    description: "Turn rent, savings, and everyday spending into a simple plan you can reuse each payday.",
    sections: [
      {
        title: "List the amounts you need to cover",
        text: "Start with the commitments that have due dates. If you want to put ₦200,000 towards rent and ₦100,000 into savings out of a ₦500,000 salary, those two fixed rules leave ₦200,000 available in the salary account.",
      },
      {
        title: "Pick a destination for each rule",
        text: "Choose a wallet when you want to set money aside for a goal within PaySplit. Choose a beneficiary when the money needs to go to an external bank account. Double-check the beneficiary name before activating the rule.",
      },
      {
        title: "Set priorities and review the result",
        text: "Put the most important rule first. Once your salary is confirmed, look at transaction history to see which allocations succeeded, which are still pending, and which were skipped.",
      },
    ],
  },
  {
    slug: "fixed-amounts-and-percentage-rules",
    topic: "Split rules",
    title: "When to use fixed amounts and percentages",
    description: "Learn how both kinds of split rules work, including what happens when your income varies.",
    sections: [
      {
        title: "Use a fixed amount for predictable bills",
        text: "A fixed rule requests the same number of naira each time. If your rent contribution is ₦150,000, a fixed rule keeps that request consistent even when your pay varies.",
      },
      {
        title: "Use a percentage when the amount should move with income",
        text: "A 10% savings rule on a confirmed ₦500,000 payment requests ₦50,000. PaySplit calculates the percentage on the confirmed payment amount, even if a higher-priority rule has already allocated some of it.",
      },
      {
        title: "Check how priorities affect available money",
        text: "PaySplit evaluates active rules in order. When the available balance cannot cover a rule in full, the rule is skipped. Review the run details and adjust the amounts or order before the next payment if needed.",
      },
    ],
  },
  {
    slug: "wallets-and-beneficiaries",
    topic: "Wallets and beneficiaries",
    title: "Choose the right destination for your salary",
    description: "Understand when to set money aside in a wallet and when to send it to a beneficiary.",
    sections: [
      {
        title: "Keep money for a goal in a wallet",
        text: "Make a wallet for expenses such as an emergency fund or an annual subscription. Add a target to see how much you have set aside and how close you are to the amount you need.",
      },
      {
        title: "Send money to an external account with a beneficiary",
        text: "Use a beneficiary for a person or organisation you pay into a bank account. Confirm the bank account details before making a rule that sends money there regularly.",
      },
      {
        title: "Keep both in one plan",
        text: "One salary can fund wallets and external payments. For example, you can put money into an emergency wallet and pay an external rent account in the same split run. Use the ledger to review each allocation individually.",
      },
    ],
  },
] as const;
