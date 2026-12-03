// Scores: averages of 32 years on dice none of these boards was chosen on (seeds 100001, 100008, ...).
export default [
 {
  "id": "worst",
  "name": "Robber country",
  "why": "Worst of 60 random boards. About 107 goods stolen a year and 7 revolts. Score 46 ± 3 (48 with the classic rules).",
  "genome": {
   "seeds": {
    "land": 329050,
    "rivers": 357828,
    "robbers": 535134
   },
   "mountains": 0.10018212502123788,
   "rivers": 3,
   "robbers": 4,
   "desert": 0.12115813488140703,
   "forest": 0.5205319678178058,
   "hills": 0.7174332280410454,
   "food": 0.5244044295744971
  },
  "scores": {
   "dev": 70.6,
   "growth": 34.7,
   "peace": 24,
   "safety": 42.9,
   "total": 48.2,
   "splits": 2.8,
   "thefts": 114.2,
   "revolts": 5.7,
   "cities": 1.1,
   "people": 77.3
  }
 },
 {
  "id": "evolved",
  "name": "Evolved board",
  "why": "Robber country after 50 epochs of Evolve (classic rules): score 48 → 71 ± 5 on unseen dice. Thefts fell from 114 to 36 a year; a new land mix gave the biggest gain. With the new rules it still beats Robber country, 66 against 46.",
  "genome": {
   "seeds": {
    "land": 508496,
    "rivers": 357828,
    "robbers": 535134
   },
   "mountains": 0.10018212502123788,
   "rivers": 3,
   "robbers": 4,
   "desert": 0.07115813488140703,
   "forest": 0.37053196781780573,
   "hills": 0.7174332280410454,
   "food": 0.5244044295744971
  },
  "scores": {
   "dev": 80.3,
   "growth": 57.1,
   "peace": 62.4,
   "safety": 81.8,
   "total": 71.1,
   "splits": 2,
   "thefts": 36.4,
   "revolts": 3.4,
   "cities": 7.4,
   "people": 114.7
  }
 },
 {
  "id": "best",
  "name": "Land of plenty",
  "why": "Best of 60 random boards: score 75 ± 4 (78 with the classic rules). About 4 revolts a year, against 7 in Robber country.",
  "genome": {
   "seeds": {
    "land": 333816,
    "rivers": 588684,
    "robbers": 254623
   },
   "mountains": 0.09834938002983108,
   "rivers": 2,
   "robbers": 4,
   "desert": 0.07158120250329375,
   "forest": 0.5976553889457137,
   "hills": 0.5368395645637065,
   "food": 0.7545849478803575
  },
  "scores": {
   "dev": 84.8,
   "growth": 64.5,
   "peace": 77.8,
   "safety": 81.7,
   "total": 77.9,
   "splits": 1.2,
   "thefts": 36.7,
   "revolts": 2.5,
   "cities": 6.3,
   "people": 131.5
  }
 },
 {
  "id": "divided",
  "name": "Divided island",
  "why": "Many splits: groups often break into 3 or 4. Peace 27, and almost 6 revolts a year.",
  "genome": {
   "seeds": {
    "land": 461618,
    "rivers": 716416,
    "robbers": 328105
   },
   "mountains": 0.10043266413267703,
   "rivers": 4,
   "robbers": 3,
   "desert": 0.07265990736428649,
   "forest": 0.7088902839226648,
   "hills": 0.7700716018909588,
   "food": 0.6658949489472434
  },
  "scores": {
   "dev": 76.7,
   "growth": 48.7,
   "peace": 49,
   "safety": 79.2,
   "total": 64.5,
   "splits": 2.4,
   "thefts": 41.6,
   "revolts": 3.8,
   "cities": 5.7,
   "people": 101.7
  }
 },
 {
  "id": "dry",
  "name": "Great desert",
  "why": "Land of plenty with far more desert. A 7 now forces many moves. Score 73 ± 3.",
  "genome": {
   "seeds": {
    "land": 333816,
    "rivers": 588684,
    "robbers": 254623
   },
   "mountains": 0.09834938002983108,
   "rivers": 2,
   "robbers": 4,
   "desert": 0.3,
   "forest": 0.5976553889457137,
   "hills": 0.5368395645637065,
   "food": 0.7545849478803575
  },
  "scores": {
   "dev": 82.3,
   "growth": 60.2,
   "peace": 72.8,
   "safety": 77.2,
   "total": 74.1,
   "splits": 1.3,
   "thefts": 45.6,
   "revolts": 2.8,
   "cities": 6.4,
   "people": 141.3
  }
 },
 {
  "id": "maze",
  "name": "Mountain maze",
  "why": "Land of plenty with more mountains and rivers. Peace falls from 62 to 48.",
  "genome": {
   "seeds": {
    "land": 333816,
    "rivers": 588684,
    "robbers": 254623
   },
   "mountains": 0.22,
   "rivers": 9,
   "robbers": 4,
   "desert": 0.07158120250329375,
   "forest": 0.5976553889457137,
   "hills": 0.5368395645637065,
   "food": 0.7545849478803575
  },
  "scores": {
   "dev": 76.1,
   "growth": 55.8,
   "peace": 62.6,
   "safety": 84,
   "total": 69.5,
   "splits": 1.7,
   "thefts": 31.9,
   "revolts": 4.3,
   "cities": 6.7,
   "people": 129.6
  }
 }
];
