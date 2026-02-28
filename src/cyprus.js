// Cyprus-specific data
const CITIES = [
  'Nicosia', 'Limassol', 'Larnaca', 'Paphos', 'Famagusta',
  'Paralimni', 'Ayia Napa', 'Polis', 'Troodos', 'Kyrenia',
  'Morphou', 'Dhekelia', 'Episkopi', 'Strovolos', 'Lakatamia',
  'Latsia', 'Aradippou', 'Kato Polemidia', 'Germasogeia', 'Mesa Geitonia'
];

const TRUCK_TYPES = [
  'Flatbed',
  'Refrigerated',
  'Box Truck',
  'Tanker',
  'Tipper',
  'Container',
  'Curtain Side'
];

// Approximate road distances (km) between major hubs
const DISTANCES = {
  'Nicosia-Limassol': 85,
  'Nicosia-Larnaca': 51,
  'Nicosia-Paphos': 150,
  'Limassol-Larnaca': 70,
  'Limassol-Paphos': 68,
  'Larnaca-Paphos': 137,
  'Larnaca-Ayia Napa': 40,
  'Nicosia-Paralimni': 75,
  'Paphos-Polis': 36,
};

function getDistance(cityA, cityB) {
  if (cityA === cityB) return 0;
  const key1 = `${cityA}-${cityB}`;
  const key2 = `${cityB}-${cityA}`;
  return DISTANCES[key1] || DISTANCES[key2] || null;
}

module.exports = { CITIES, TRUCK_TYPES, DISTANCES, getDistance };
