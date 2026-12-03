# Semantic model: Mannahatta

**Idea:** growth and territory. A group of people lands on an untouched, board-game Manhattan. Each day one roll of the dice decides which land they may enter. They gather, build and grow. If they develop too slowly, they split, and the rebels become rivals.

The user plays the group, and also designs the land.

## World

| Thing | Meaning |
|---|---|
| **Tile** | A hexagon, 300 m radius, at a real place on Earth. 253 land tiles. |
| **Day** | One roll. A game is 365 days of real 2025 weather, starting April 1. |
| **Group** | People, resources, settlements and land. At most 4 groups: ours and 3 rebel bots. |
| **Settlement, city** | Homes. They gather from their own land. |
| **Territory** | Tiles owned by one group |

| Roll | Land | Gives | Chance |
|---|---|---|---|
| 3, 4 | Forest | lumber | 14% |
| 5, 6 | Pasture | wool, meat | 25% |
| 7 | Desert | nothing | 17% |
| 8, 9 | Fields | 2 grain | 25% |
| 10, 11 | Hills | brick | 14% |
| 2, 12 | Mountains | ore | 6% |

## Rules

- A group may move to a neighboring tile of the rolled land, or stay. On a 7 it must enter a neighboring desert.
- Each day it gathers from its tile. A settlement also works 2 of its tiles, a city 4.
- 1 food (meat or grain) feeds 5 people for a day. With no food, people leave.
- **Costs:** settlement 2 lumber, 2 brick, 1 wool, 2 food. City 2 ore, 2 brick, 3 food. Bridge 2 lumber.
- A settlement claims the empty tiles around it. Walking on empty land next to your own claims it too.

**Development (0 to 100)** = food supply 40 + buildings 30 + land 30, compared with the number of people. The level people expect rises from 35 to 80 over the year.

**Hints and undo:** each player has 3 hints (the robot's choice for this roll, with its reason) and 3 undos (take the last move back and choose again with the same roll). An undo makes people grumble: development −4, fading by 0.5 a day.

**Rebellion:** after 10 days in a row below that level, a third of the people leave and form a bot group (the first 30 days are safe). Once there are 4 groups, people just leave. Any group can split.

**End:** after 365 days, the highest development wins. If our people die out, the game ends.

### New rules (each can be switched off)

| Rule | What it does | Spatial idea |
|---|---|---|
| Roads | A step walked 3 times becomes a road. If no tile of the rolled land is next door, a group may follow a road instead. The planner and the travel-time distance both use roads. | The map remembers how it was used; travel time changes with use. |
| Robbers learn | A robber remembers each place it stole (the victim's nearest settlement) and, with no fresher memory, goes back to the one with the best mix of nearness and past success (distance − 3 × times). | Long-term memory of places, not just recent sightings. |
| Floods | On days of the real 2025 record with more than 20 mm of rain, land below 5 m by the shore or a river floods for 3 days: no harvest, no entry. | Height and real weather data shape where it is safe to live. |
| Seasons | December to March, fields give half. From September, barns hold 50% more food. | Time changes what a place is worth. |
| Trading | Two groups whose people or settlements are within 6 tiles trade 2 for 2: what one needs for what the other has spare. Trust grows with each trade (trades come more often). Rebels refuse for 30 days. | Proximity creates relationships. |
| Landmarks | Seven real places (Collect Pond, Minetta Brook, Turtle Bay, Murray Hill, Harlem Heights, Inwood Hill, The Battery), placed by latitude and longitude, give a one-time gift to the first group that settles next to them. The robot ignores them. | Named, real locations on top of the generated board. |
| Fading fog | Land not seen for 60 days becomes unknown again (own land never does). | Memory decays with time and distance. |

Effect over 48 unseen years (bot play, same boards and dice): classic score 69, all rules 62. Seasons is the hardest rule; trading raises development by about 5 when two groups live near each other; landmarks, roads, floods and fading fog each move the score by less than the dice do.

## Location (three frames of reference)

| Frame | Example |
|---|---|
| **Board** | tile (q, r) = (-15, 6) |
| **Earth** | latitude, longitude and height in meters |
| **Home** | tiles from the nearest settlement of the group |

## Distance (two metrics, plus tiles)

| Distance | Unit | Used for |
|---|---|---|
| **Travel time** | expected days under the dice odds | Judging how hard a place is to reach. Shown when you point at a tile. |
| **Straight distance** | km and tiles (about 520 m each) | Sight, spacing between settlements, robbers |

A mountain 1 tile away can be about 18 days away; a field 1 tile away about 4.

## Agents

| | Group (people) | Robber |
|---|---|---|
| **Goal** | Develop and hold together | Steal goods |
| **Performance** | Development, 0 to 100 | Goods stolen |
| **Moves** | By the dice | One tile a day |
| **Scans** | 2 tiles; 3 from high ground; 1 less in rain or snow | same |
| **Landmarks** | Good sites, rich land, robbers seen | Places where people were seen |
| **Plans** | Weighs every known tile within 7 steps, 24 rolls ahead, using the dice odds | Shortest path to the nearest remembered prey, then hides |

- **The robot on autoplay** plays short-sighted: the best tile for today. Its 24-roll planner is kept for its 3 hints, which it spends when it is in trouble (unrest, or under 3 days of food). After each day it looks back; if a short-sighted move went badly (development fell, people left, or it was robbed) and the planner would have chosen differently, it undoes the move and replays the planner's choice. Each regret raises its trust in the planner by 10%, so undos become rarer as the year goes on. Its hint days and undo days are reported at the end.
- **Limited knowledge:** groups plan only with tiles they have seen. Pale tiles are unknown. Our first knowledge is the coast, seen from the ship.
- **Memory:** some land is rich (double) and can only be found by visiting. Robber sightings fade after 15 days.

## Environment

| Property | Choice |
|---|---|
| Physical or abstract | A game board on a physical place |
| Observability | Partial |
| Agents | Multi-agent: one per tile, one owner per tile |
| Dynamic or static | Dynamic: weather, robbers, buildings, rebels |
| Deterministic or not | Non-deterministic: dice. The same dice seed repeats a game exactly. |

| Concept | Where |
|---|---|
| **Obstacles** | Rivers without a bridge, rival land, robbers and other groups, the sea. Mountains block sight. |
| **Hindrances** | Desert (gives nothing, forces moves), snow (fields give nothing), rain and snow (shorter sight), robbers |
| **Affordances** | Rich land (double), fields by a river (+1 grain), high ground (sees farther), city walls (robbers cannot steal there), bridges |

## Scores for a board (0 to 100)

| Score | Meaning | Weight |
|---|---|---|
| **Development** | Average of all groups, all days | 40% |
| **Land** | Average share of the island owned (half = 100) | 25% |
| **Peace** | 100 less 12 per revolt and 25 per group that dies | 20% |
| **Safety** | 100 less half the goods stolen | 15% |

## Making environments

A board is described by: mountains, rivers, robbers, desert, forest, hills, food land, and random seeds.
A bot plays our group in both modes, so boards can be compared.

- **Choose (manual):** two variations side by side; keep one; get two more from it.
- **Evolve (automatic):** each epoch changes one thing, then plays the old and the new board on the same 8 **new** dice years, and keeps the change only if the new board does better on those same years (a paired comparison, so luck cancels). At the end, the start and final boards are both tested on 16 years neither has played, reported as average ± a 95% range. One year's score swings by about ±11 with the dice alone, so single games prove little.
- **Change cost (rule 8):** each step away from the starting board (one STEP of a setting, or one moved seed) costs 0, 1 or 2 points. A change is kept only if the score minus the cost beats the current board's, so Evolve looks for the cheapest land that makes people happy.
- The saved boards' scores are averages of 32 unseen years, with the new rules on (the texts also give the classic score where it differs).

## Real data

Ground height: AWS Terrain Tiles. Shoreline: NYC borough boundaries. Daily weather 2025: Open-Meteo archive (ERA5).

**Not real:** land types, peaks and inland rivers are invented (mountains prefer high, steep ground). Heights are modern. The Harlem and East Rivers are widened to one tile. "True height" is to scale; the default view is 4 times taller.