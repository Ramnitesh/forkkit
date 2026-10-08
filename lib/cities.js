/*
 * Cities used to generate /<industry>/<city> landing pages.
 *
 * `areas` are well-known neighbourhoods used only to make each page's
 * copy locally relevant — keep them factual and current.
 */

export const CITIES = [
  {
    slug: "delhi",
    name: "Delhi",
    region: "Delhi-NCR",
    areas: ["Connaught Place", "Saket", "Karol Bagh"],
  },
  {
    slug: "mumbai",
    name: "Mumbai",
    region: "Maharashtra",
    areas: ["Bandra", "Andheri", "Colaba"],
  },
  {
    slug: "bengaluru",
    name: "Bengaluru",
    region: "Karnataka",
    areas: ["Indiranagar", "Koramangala", "Jayanagar"],
  },
  {
    slug: "hyderabad",
    name: "Hyderabad",
    region: "Telangana",
    areas: ["Banjara Hills", "Gachibowli", "Jubilee Hills"],
  },
  {
    slug: "chennai",
    name: "Chennai",
    region: "Tamil Nadu",
    areas: ["T. Nagar", "Adyar", "Anna Nagar"],
  },
  {
    slug: "pune",
    name: "Pune",
    region: "Maharashtra",
    areas: ["Koregaon Park", "Baner", "Kothrud"],
  },
  {
    slug: "kolkata",
    name: "Kolkata",
    region: "West Bengal",
    areas: ["Park Street", "Salt Lake", "New Town"],
  },
  {
    slug: "ahmedabad",
    name: "Ahmedabad",
    region: "Gujarat",
    areas: ["Navrangpura", "SG Highway", "Maninagar"],
  },
  {
    slug: "jaipur",
    name: "Jaipur",
    region: "Rajasthan",
    areas: ["C-Scheme", "MI Road", "Malviya Nagar"],
  },
  {
    slug: "lucknow",
    name: "Lucknow",
    region: "Uttar Pradesh",
    areas: ["Gomti Nagar", "Hazratganj", "Aliganj"],
  },
  {
    slug: "surat",
    name: "Surat",
    region: "Gujarat",
    areas: ["Athwa", "Vesu", "Adajan"],
  },
  {
    slug: "kochi",
    name: "Kochi",
    region: "Kerala",
    areas: ["Marine Drive", "Kakkanad", "Panampilly Nagar"],
  },
  {
    slug: "indore",
    name: "Indore",
    region: "Madhya Pradesh",
    areas: ["Vijay Nagar", "Palasia", "Rau"],
  },
  {
    slug: "nagpur",
    name: "Nagpur",
    region: "Maharashtra",
    areas: ["Dharampeth", "Civil Lines", "Sitabuldi"],
  },
  {
    slug: "chandigarh",
    name: "Chandigarh",
    region: "Punjab & Haryana",
    areas: ["Sector 17", "Sector 35", "Manimajra"],
  },
];

export const CITY_BY_SLUG = Object.fromEntries(
  CITIES.map((city) => [city.slug, city])
);

export function getCity(slug) {
  return CITY_BY_SLUG[slug] || null;
}
