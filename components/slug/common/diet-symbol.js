"use client";

export const DietSymbol = ({ diet, title }) => {
  const isNonVeg = diet === "nonveg";

  const label = title || (isNonVeg ? "Non-Veg" : "Veg");

  return (
    <span
      aria-label={label}
      title={label}
      className={[
        "relative inline-flex shrink-0 items-center justify-center",
        "h-[clamp(13px,1.15vw,17px)]",
        "w-[clamp(13px,1.15vw,17px)]",
        "rounded-[3px] border-[2px]",
        isNonVeg ? "border-red-500" : "border-green-600",
      ].join(" ")}
    >
      {isNonVeg ? (
        <span
          className={[
            "block h-0 w-0",
            "border-l-[clamp(2px,0.28vw,4px)]",
            "border-r-[clamp(2px,0.28vw,4px)]",
            "border-b-[clamp(5px,0.5vw,7px)]",
            "border-l-transparent",
            "border-r-transparent",
            "border-b-red-500",
          ].join(" ")}
        />
      ) : (
        <span
          className={[
            "block rounded-full bg-green-600",
            "h-[clamp(4px,0.4vw,6px)]",
            "w-[clamp(4px,0.4vw,6px)]",
          ].join(" ")}
        />
      )}
    </span>
  );
};
