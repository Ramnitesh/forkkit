export const getGreeting = (hour, pick) => {
  const greetings =
    hour < 5
      ? [
          "Working late?",
          "Burning the midnight oil?",
          "Hope you had a great day",
        ]
      : hour < 12
        ? [
            "Good morning",
            "Rise and shine",
            "Have a great morning",
            "Ready for a great day?",
          ]
        : hour < 17
          ? [
              "Good afternoon",
              "Hope your day is going well",
              "Keep up the great work",
            ]
          : hour < 21
            ? [
                "Good evening",
                "Hope you're having a great evening",
                "Winding down the day?",
              ]
            : ["Good night", "Still going strong?", "Wrapping up the day?"];

  return greetings[Math.floor(pick * greetings.length)];
};
