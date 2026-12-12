/* The occasions a campaign can be about, and how a campaign is worded. */

export const OCCASIONS = [
  {
    id: "ganesh-chaturthi",
    label: "Ganesh Chaturthi",
    emoji: "🙏",
    greeting: "Happy Ganesh Chaturthi!",
    defaultMessage:
      "Celebrate this auspicious occasion with us and enjoy our special offer!",
  },
  {
    id: "navratri",
    label: "Navratri",
    emoji: "💃",
    greeting: "Happy Navratri!",
    defaultMessage:
      "Celebrate this auspicious occasion with us and enjoy our special offer!",
  },
  {
    id: "dussehra",
    label: "Dussehra",
    emoji: "🏹",
    greeting: "Happy Dussehra!",
    defaultMessage:
      "Celebrate this auspicious occasion with us and enjoy our special offer!",
  },
  {
    id: "diwali",
    label: "Diwali",
    emoji: "🪔",
    greeting: "Happy Diwali!",
    defaultMessage: "Light up your Diwali with our special festive offer!",
  },
  {
    id: "holi",
    label: "Holi",
    emoji: "🌈",
    greeting: "Happy Holi!",
    defaultMessage:
      "Celebrate Holi with your loved ones and enjoy our special offer!",
  },
  {
    id: "christmas",
    label: "Christmas",
    emoji: "🎄",
    greeting: "Merry Christmas!",
    defaultMessage: "Make this Christmas extra special with our festive offer!",
  },
  {
    id: "new-year",
    label: "New Year",
    emoji: "🎉",
    greeting: "Happy New Year!",
    defaultMessage: "Start the new year with something special from us!",
  },
  {
    id: "valentines-day",
    label: "Valentine's Day",
    emoji: "❤️",
    greeting: "Happy Valentine's Day!",
    defaultMessage: "Celebrate love with our special Valentine's Day offer!",
  },
  {
    id: "custom",
    label: "Custom Occasion",
    emoji: "✨",
    greeting: "Special Offer",
    defaultMessage: "Enjoy our exclusive special offer for a limited time!",
  },
];

export const formatValidDate = (date) => {
  if (!date) return "";

  const parsed = new Date(`${date}T00:00:00`);

  if (Number.isNaN(parsed.getTime())) {
    return date;
  }

  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export const getCampaignTitle = (campaign) => {
  if (campaign.occasionId === "custom") {
    return campaign.customOccasion || "Special Offer";
  }

  return (
    OCCASIONS.find((item) => item.id === campaign.occasionId)?.label ||
    "Special Offer"
  );
};

export const getCampaignEmoji = (campaign) => {
  return (
    OCCASIONS.find((item) => item.id === campaign.occasionId)?.emoji || "✨"
  );
};

export const getCampaignGreeting = (campaign) => {
  if (campaign.occasionId === "custom") {
    return campaign.customOccasion || "Special Offer";
  }

  return (
    OCCASIONS.find((item) => item.id === campaign.occasionId)?.greeting ||
    "Special Offer"
  );
};
