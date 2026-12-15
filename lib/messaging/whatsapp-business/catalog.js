/*
 * The templates Indocia defines once in the platform catalog. The platform
 * creates them in every connected business's WhatsApp account and tracks
 * approval. Use UTILITY with named params. Changing text makes a new version
 * that Meta must re-approve.
 */
export const CATALOG_TEMPLATES = [
  {
    name: "indocia_order_update",
    language: "en",
    category: "UTILITY",
    parameterFormat: "named",
    components: [
      {
        type: "BODY",
        text: "Hi {{first_name}}, your order {{order_ref}} is {{order_status}}.",
        example: {
          body_text_named_params: [
            { param_name: "first_name", example: "Asha" },
            { param_name: "order_ref", example: "ORD-1042" },
            { param_name: "order_status", example: "ready for pickup" },
          ],
        },
      },
      { type: "FOOTER", text: "Reply STOP to opt out" },
    ],
  },
];
