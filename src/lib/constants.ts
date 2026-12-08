import type { ItemCategory } from "@/types";

export const ITEM_CATEGORIES: Array<{
  value: ItemCategory;
  label: string;
  description: string;
}> = [
  {
    value: "electronics",
    label: "Electronics",
    description: "Laptops, phones, earbuds, chargers, calculators",
  },
  {
    value: "accessories",
    label: "Bottles & Accessories",
    description: "Water bottles, glasses, watches, umbrellas",
  },
  {
    value: "bags",
    label: "Bags & Backpacks",
    description: "Backpacks, totes, laptop sleeves, gym bags",
  },
  {
    value: "documents",
    label: "IDs & Documents",
    description: "Student IDs, wallets, notebooks, folders",
  },
  {
    value: "keys",
    label: "Keys & Lanyards",
    description: "Dorm keys, car fobs, keychains, access cards",
  },
  {
    value: "clothing",
    label: "Clothing & Gear",
    description: "Jackets, hoodies, hats, scarves",
  },
  {
    value: "other",
    label: "Other Belongings",
    description: "Sports gear, instruments, lab equipment",
  },
];

export const CAMPUS_LOCATIONS = [
  {
    label: "Main Science Library — 2nd Floor Study Commons",
    building: "Main Science Library",
    lat: 37.8719,
    lng: -122.2585,
    placeId: "campus_lib_2f",
  },
  {
    label: "Student Union & Dining Atrium",
    building: "Student Union",
    lat: 37.8696,
    lng: -122.2597,
    placeId: "campus_union_atrium",
  },
  {
    label: "Engineering Hall — Lecture Room 204",
    building: "Engineering Hall",
    lat: 37.8742,
    lng: -122.2571,
    placeId: "campus_eng_204",
  },
  {
    label: "Recreation & Wellness Center — Locker Lobby",
    building: "Recreation Center",
    lat: 37.8685,
    lng: -122.2624,
    placeId: "campus_rec_lobby",
  },
  {
    label: "North Transit Plaza — Shuttle Bay B",
    building: "North Transit Plaza",
    lat: 37.8751,
    lng: -122.2602,
    placeId: "campus_transit_b",
  },
  {
    label: "Central Quad — South Bench Area",
    building: "Central Quad",
    lat: 37.8711,
    lng: -122.259,
    placeId: "campus_quad_south",
  },
];

export const SAFE_HANDOFF_VENUES = [
  {
    id: "venue-union-desk",
    name: "Student Union Information & Lost/Found Desk",
    hours: "Mon–Fri 8:00 AM – 8:00 PM · Sat 10:00 AM – 4:00 PM",
  },
  {
    id: "venue-library-desk",
    name: "Main Science Library Security & Circulation Desk",
    hours: "Daily 7:30 AM – 11:00 PM",
  },
  {
    id: "venue-safety-kiosk",
    name: "Campus Safety & Transit Welcome Kiosk",
    hours: "24/7 Staffed Verification Point",
  },
];
