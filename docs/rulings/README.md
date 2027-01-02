# Rulings

Where the rules are ambiguous, or where we chose to differ, one line says what we do and why. "Later" marks things left out on purpose.

| Topic | What we do | Test |
|---|---|---|
| Partial squares | A square is open if at least half of it, and its middle, is free of walls and furniture. | `packages/crpg/test/scene.test.ts` |
| Areas | Counted on the grid the way the rulebook draws them: a 20-foot burst covers 44 squares. An area starts at a grid corner. | `packages/rules/test/basics.test.ts` |
| Full attack | One command per attack. After the first you may still decide to move instead. | `packages/rules/test/fight.test.ts` |
| Spells that take a round to cast | They work just before the caster's next turn, and damage in between can break them. Where they land is chosen at the start, not at the end. | `packages/rules-data/test/slice.test.ts` |
| Bonus damage on spells (evoker) | Added once per spell: to the one roll of an area, or to the first missile or ray that strikes. | `packages/rules-data/test/slice.test.ts` |
| Exertion at 0 hit points | The action happens first, then it costs 1 hit point, unless it has healed its doer. | `packages/rules-data/test/slice.test.ts` |
| Down to one action in the middle of a turn | What has been done counts: after standing up at 0 hit points there is no blow left. What is under way, such as a walk or a charge, is finished, but a full attack gets no further blows. | `packages/rules/test/falling.test.ts` |
| Shooting into melee | -4 if the target or a friend beside it threatens the other. Somebody helpless counts only if the other has struck at them since its last turn began. The smaller penalty against much larger targets: later. | `packages/rules/test/fight.test.ts` |
| Helpless creatures | Dexterity counts as 0 everywhere: -5 on AC, Reflex saves and everything else that uses it. | `packages/rules-data/test/slice.test.ts` |
| Waking a sleeper | A standard action for anyone within reach. | `packages/rules-data/test/slice.test.ts` |
| Web | Those who are stuck cannot move and get -2 on attacks and -4 Dexterity until they break free with a standard action. Any fire sets webs alight: 2d4 for whoever is in them, they are free, and the fire takes the next square a round later. | `packages/rules-data/test/slice.test.ts`, `ground.test.ts` |
| Ground | Oil burns 2 rounds for 1d3. On oil and grease one check of DC 10 (Acrobatics) a round, or no further and a save against Reflex, else prone. Ice costs double and makes Acrobatics harder by 5. Steam gives 20 % concealment, like smoke. | `packages/rules-data/test/ground.test.ts` |
| Ground, beyond the rulebook | All fire, cold and electricity in an area touches the ground, and what strikes one creature touches the ground under it. Water freezes, boils to steam, and carries lightning to others in it for half. Ice needs a check of DC 5 before the -5. Any other fire: 1d6, for 3 rounds. A ground is felt once a round. A game takes any of it out with `without:` or changes it. | `packages/rules-data/test/ground.test.ts` |
| Wizard's bonus feat at level 5 | Spell Focus and Combat Casting may be chosen, because metamagic and crafting feats don't exist yet. | |
| Bonded object | It cannot be lost or broken, and nobody has to hold it. Which spell it casts is chosen first, as a free action, and costs nothing until the spell is cast. No scrolls are written with it. | `packages/rules-data/test/arcane-bond.test.ts` |
| Familiars | Cat, hawk, raven, rat, toad, viper and weasel. Bat, lizard, monkey and owl: later. The hawk helps with every Perception check, whatever the light. Alertness holds while it lives, however far away it is. | `packages/rules-data/test/familiar.test.ts` |
| Familiars in a fight | They keep out of it: they stay where they are, and nobody can hurt or notice them. With **Into the Fray** they take part from the next fight on. Tiny ones reach the squares beside them. | `packages/crpg/test/pets.test.ts` |
| Familiars that carry a touch | From level 3 on a touch spell of the master reaches from where the familiar stands, with the attack roll of the master. They need not touch each other first, and it costs the familiar nothing but the danger. | `packages/rules-data/test/familiar.test.ts` |
| Familiars that die | Back after the next night, instead of a week later for 200 gold per level. | `packages/rules-data/test/familiar.test.ts` |
| Familiars, the rest | The empathic link and talking with each other are for the story. Sharing spells that only work on oneself: later. | |
| Tired twice | Whoever is fatigued and gets it again is exhausted, but not from the cantrip. More than exhausted is nobody. | `packages/rules-data/test/cantrips.test.ts` |
| One-handed weapons in both hands | Always count as one-handed. Later. | |
| Rusty equipment of skeletons | The broken weapon and armor are items of their own. | |
| Mirror Image | Only hits can destroy a double; near misses don't. | `packages/rules-data/test/content.test.ts` |
| Command | Drop, fall or halt. Whatever the word, the next turn is gone. Approach and flee: later, with fear. | `packages/rules-data/test/content.test.ts` |
| Spiritual Weapon | Strikes at the start of the caster's turn and looks for the nearest enemy when its target is down. Redirecting it by hand: later. | `packages/rules-data/test/content.test.ts` |
| Cures against the undead | Need reach and allow a Will save for half, but no touch attack roll. | `packages/rules-data/test/content.test.ts` |
| Domains | One more slot per spell level that takes any spell, instead of a domain spell only. 30 of the domains of the Core Rulebook. The Animal domain does without speaking with animals: a story can ask for `feature.animal-domain` instead. Missing: Artifice, Repose and Rune. Domain spells that would do nothing here, such as Endure Elements or Gaseous Form, are missing too, and so are Animate Dead and Heat Metal. | `packages/rules-data/test/cleric-domains.test.ts` |
| Clerics who channel negative energy | The evil always, the neutral if they choose so, the good never. Without a choice a neutral cleric channels positive energy. Whoever harms the living with it is spared themselves. | `packages/rules-data/test/cleric-energy.test.ts` |
| Alignment domains | Chaos, Evil, Good and Law are for clerics of that alignment only. There are no deities yet that would limit the other domains. | `packages/rules-data/test/cleric-domains.test.ts` |
| Damage that is not lethal | Counts as damage. So Storm Burst hurts like a club, and Calming Touch only ends fear and sickness. | `packages/rules-data/test/cleric-domains.test.ts` |
| Resistant Touch | The cleric keeps their own bonus meanwhile. | `packages/rules-data/test/cleric-domains.test.ts` |
| Liberation | At the start of a turn, for one of the rounds a day, whatever holds the cleric is gone for good: hold spells, paralysis, webs, roots, slowness. | `packages/rules-data/test/cleric-domains.test.ts` |
| Touch of Darkness | Without the feat Blind-Fight, which does not exist yet. | |
| Mist and fog | 20 % of all attacks miss whoever stands in it, near or far. The rulebook has 50 % beyond 5 feet. Fire burns it away. | `packages/rules-data/test/divine-spells.test.ts` |
| Sanctuary | Asks for a save against blows and shots with weapons, not against touches of magic. Whoever has failed misses the target until it ends. | `packages/rules-data/test/divine-spells.test.ts` |
| Magic Weapon, Align Weapon, Bless Weapon | Lie on the person and all of their made weapons, not on one weapon. | `packages/rules-data/test/divine-spells.test.ts` |
| Suggestion | One suggestion is there: to keep out of the fight. Animals and whatever has no mind do not understand it. A blow ends it. | `packages/rules-data/test/divine-spells.test.ts` |
| Calm Emotions, Rage | A round per level without concentrating. | `packages/rules-data/test/divine-spells.test.ts` |
| Remove Paralysis | Frees one creature. | `packages/rules-data/test/divine-spells.test.ts` |
| Detect Thoughts | Shows at once what enemies are up to, instead of over three rounds and with a save. | `packages/rules-data/test/divine-spells.test.ts` |
| Inflict spells | A touch attack against whoever does not want it, then a Will save for half. | `packages/rules-data/test/cleric-energy.test.ts` |
| Rogue talents that let you roll twice | Charmer, Honeyed Words, Hard to Fool and Fast Fingers work by themselves with the first such check of the day, instead of being announced. | `packages/rules-data/test/rogue-talents.test.ts` |
| Rogue talents left out | Ledge Walker, Quick Disable, Rogue Crawl, Surprise Attack and Trap Spotter: what they change does not exist here yet, or works that way for everybody. | |
| Minor and Major Magic | The spells in the list of the talent. Sleep and Grease are not among them. The caster level is the level of the character. | `packages/rules-data/test/rogue-talents.test.ts` |
| Selective Channeling | Leaves out all enemies, however many there are. With negative energy it leaves out all friends. | `packages/rules-data/test/content.test.ts` |
| Summoned beasts | Plain animals, without the celestial or fiendish template. Later. | |
| Shadows | Strength 0 kills, but the dead don't rise as shadows. Later. | |
| Two-Handed Fighter | Shattering Strike does nothing yet, because nothing can be broken. | |
| Collapsed creatures | Someone whose Strength or another score is 0 no longer counts as standing: a side with only such members has lost. | |
| Parrying | The defender rolls an attack; it has to beat the total of the blow that hits. | |
| Counterspells | Readied, as in the rulebook, against any enemy instead of a chosen one. A game can make it an immediate action with one line. The same spell works if somebody in the party has recognised it with Spellcraft; Dispel Magic needs a caster level check. | `packages/rules-data/test/reactions.test.ts` |
| Saving Shield | Asked after the roll, and only if the 2 armor class turn the blow into a miss. | `packages/rules-data/test/reactions.test.ts` |
| Several reactions to one thing | One question for the whole party. One creature tries once, and if it fails the others are asked again. | `packages/rules-data/test/reactions.test.ts` |
| Trip weapons | Whoever fails badly with one lets go instead of falling, and keeps the weapon in hand. | `packages/rules-data/test/content.test.ts` |
| Average hit points | Monsters and heroes use average hit dice, heroes the maximum at level 1. | `packages/rules-data/test/slice.test.ts` |
| Noticing hidden things | A creature rolls when the thing comes into range and sight, and again each time it gets 10 feet nearer than ever before. The rulebook leaves open how often. Nobody is told about a failure. | `packages/rules/test/secrets.test.ts` |
| Distraction | Fighting does not make it harder to notice things. Put it into the DC. | |
| Searching | A move action for everything within 10 feet that is in sight, with one roll for each hidden thing. | `packages/rules/test/secrets.test.ts` |
| Skills with several fields | Craft, Perform and Profession are one skill each. Knowledge has its ten fields. | `packages/rules-data/test/skills.test.ts` |
| Knowing creatures | Every hero rolls by themselves when a fight begins, once for each kind of creature in each fight. The rulebook allows one try; here later meetings roll again, and nothing is forgotten. A piece of information is one of four parts. | `packages/rules/test/lore.test.ts` |
| Versions of a creature | What protects or betrays it, and its abilities, are known for the whole kind. Numbers belong to the version. | `packages/rules/test/lore.test.ts` |
| Taking 10 and taking 20, helping others, opposed checks | Later. | |
| Flying | Fights have no heights. Those who fly have their flying speed as speed, and difficult ground does not slow them. | `packages/rules-data/test/bestiary.test.ts` |
| Tiny creatures | Imps reach 5 feet, so that they don't have to enter the square of their enemy. | |
| Devils, demons and archons | Teleporting, summoning each other, most spell-like abilities, diseases and the archons' magic circle: later. | |
| Aura of menace | One save for each enemy and fight. Hitting the archon ends it. | `packages/rules-data/test/bestiary.test.ts` |
| Smite of celestial and fiendish beasts | A swift action. It lasts until the end of the fight. | `packages/rules-data/test/bestiary.test.ts` |
| Light rays of the lantern archon | Both rays are one standard action. | `packages/rules-data/test/bestiary.test.ts` |
| Burning | A Reflex save when it starts. Putting it out is a full-round action with another one. | `packages/rules-data/test/bestiary.test.ts` |
| Infernal wounds | Bleeding that any magical healing ends. | `packages/rules-data/test/bestiary.test.ts` |
| Dretches | A cloud that nauseates nearby enemies stands in for their spells. | `packages/rules-data/test/bestiary.test.ts` |
| Whirlwind | An action that hurts and knocks down enemies within 5 feet, instead of a shape to take on. | `packages/rules-data/test/bestiary.test.ts` |
| Elementals of earth and water | Earth glide, drench, vortex and water mastery: later. | |
| Preparing spells | Ready at once after a night, until the first spell of the day. Later a slot whose spell is taken out waits for the next night, and empty slots can still be filled. It takes no time. | `packages/rules/test/prepare.test.ts` |
| Light | The spell is cast on somebody, not on an object: the light goes with them. In a fight the squares are lit anew before each turn, wherever the bearer has stopped. | `packages/rules-data/test/content.test.ts`, `packages/crpg/test/light.test.ts` |
| Cantrips and orisons | Whoever has any has all of their list, always, whether they prepare spells or know only a few. The rulebook lets them choose some; we leave that out. | `packages/rules/test/prepare.test.ts` |
| Lullaby | Nobody has to concentrate. It lasts one round, and one more per level, so that Sleep can follow. | `packages/rules-data/test/cantrips.test.ts` |
| Dazzled | -1 on all of Perception, because it is one skill for eyes and ears. | `packages/rules-data/test/cantrips.test.ts` |
| Fatigued | Ends with what has caused it, or with a night. No charging; walking fast between fights stays possible. Nothing makes the tired exhausted yet. | `packages/rules-data/test/cantrips.test.ts` |
| Virtue | Its hit point goes with it after a minute. Points from somewhere else stay. | `packages/rules-data/test/cantrips.test.ts` |
| Jolt | A rare cantrip from the publisher's own pages, not from the core rules. A game can leave it out with one line. | `packages/rules-data/test/cantrips.test.ts` |
| Small spells that change nothing in a fight or a conversation | Finding magic or poison, mending, moving and opening things from afar, reading, sounds and the like: later. | |
| Spellbooks | 3 spells and the Intelligence bonus, 2 more with each level. Copying a scroll takes no check, no money and no time, and uses it up. | `packages/rules/test/prepare.test.ts` |
| Scrolls and wands | Anybody with the spell on a list can use them, arcane or divine, in any armor. Failing costs the action, not the thing. No mishaps. | `packages/rules-data/test/devices.test.ts` |
| Scribe Scroll | Writing takes no time and no check, only the spell of the day and the money. The scroll has the lowest caster level that will do, and no metamagic. Cantrips are not written down. | `packages/rules/test/prepare.test.ts` |
| Scrolls that harm | Reading them defensively: later. | |
| A charge with one action | Whoever has only one action in their turn, as in a surprise round, can charge as far as their speed, as in the rulebook. | `packages/rules/test/fight.test.ts` |
| A spell as the first blow | It opens the fight. Whoever has noticed nothing is struck in the surprise round; if they are on guard, initiative comes first. | `packages/crpg/test/strike.test.ts` |
| Spells of a full round as the first blow | They do not fit into a surprise round, and follow in the first turn after it. | `packages/crpg/test/strike.test.ts` |
| Areas on the ground without a fight | They stay for as long as the spell says. Clouds and the like act on creatures only in a fight. Ground acts always, once in six seconds, and whatever holds or trips somebody then lets go after one round. | `packages/crpg/test/strike.test.ts`, `underfoot.test.ts` |
| Lying on the ground | In a fight one crawls 5 feet with a move action, or stands up with one; both provoke. Nobody gets up unasked: a blow or a step while lying is done from the ground, and the action bar offers standing up first. After it everybody who is able gets up by themselves, and so does whoever lies there on the road, within six seconds. | `packages/rules/test/fight.test.ts`, `packages/crpg/test/meet.test.ts`, `apps/studio/test/desk.test.ts` |
| Keeping out of harm | Between fights heroes go around ground that would hurt one of them, and ask before they walk through. A game can switch it off with `careful: false`. | `packages/crpg/test/underfoot.test.ts` |
| Harm on the way in a fight | A way leads around harmful ground if the movement is enough, otherwise it wants a second press. Whoever crosses a patch pays for it once. Enemies weigh what it does on average. | `packages/rules-data/test/through-harm.test.ts`, `packages/mind/test/ground.test.ts` |
| Who falls into a pit | Whoever has half their squares over it and fits in. Too large, or the bottom is full: they stay up. There is no save for walking in on purpose or being pushed. | `packages/rules-data/test/pits.test.ts` |
| The edge of a pit | The save at the end of a turn is for those who are up and beside it. Without a DC, as in a pit of a scene, the edge is safe. | `packages/rules-data/test/pits.test.ts` |
| Climbing out | A quarter of the speed with each move action, all of it up or down the wall. Whoever is prone stands up first. A speed for climbing takes 10 on every check. | `packages/rules-data/test/pits.test.ts` |
| Holding on | Damage makes a climber check again. The pit's own damage does not: otherwise nobody would ever leave the spiked one. | `packages/rules-data/test/pits.test.ts` |
| A soft bottom | The fall counts as 10 feet less, and what is left hurts. | `packages/rules-data/test/pits.test.ts` |
| Acid and gear | The acid of a pit hurts creatures, not what they carry. | `packages/rules-data/test/pits.test.ts` |
| Pits and other ground | Nothing is poured over a pit, and no second pit opens in it. Nobody charges across one. | `packages/rules-data/test/pits.test.ts` |
| Looking into a pit | A deep one hides those inside from everybody further away than 10 feet. | `packages/rules-data/test/pits.test.ts` |
| The end of a pit, or of the fight | Everybody comes up beside it, the dead as well. After the fight they are helped out, without checks. | `packages/rules-data/test/pits.test.ts` |
| Songs and other stances paid by the round | They need a fight and end with it, or when the singer cannot act. Beginning costs a standard action and one round, each further turn one more, stopping nothing. Only one at a time. Whoever hears and sees nothing of it, the undead, constructs and vermin, gets nothing. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Inspire Competence | One round for one round, and also between fights, before a skill check. Never for sneaking or for the bard. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Versatile Performance | Perform is one skill here, so a bard chooses kinds of performing. Perform counts if its total is higher. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Countersong, Distraction | They help everybody within 30 feet, enemies too, as the rulebook says. The Perform check is thrown when the song begins and at the start of each of the bard's turns, and counts until the next one. Whoever is held already gets their new save at that moment. Kinds of performing make no difference. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Spells that are over in an instant | What Sound Burst and Color Spray leave behind is no spell any more, so a song frees nobody from it. It still helps with the save itself. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Fascinate | Only in a fight, like all harmful things. "No fight nearby": no enemy of the listener but the bard within 30 feet. The new save for a possible danger comes whenever such an enemy ends a turn within 30 feet. An attack, a wound or a hostile spell ends it, and a friend can shake them awake. If nobody listens any more, the song ends by itself. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Lore Master | Later. | |
| Corrupting Touch, Laughing Touch | A second corrupting touch lasts longer and never frightens more. Laughter works once a day on each creature, and only on what has a mind. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Fey bloodline, level 3 | Ignores all difficult ground, not only undergrowth, because the ground does not say what it is made of. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Draconic bloodline, arcana | 1 more damage per die for every spell with the energy, also from a scroll or a wand, and for what a spell does in later rounds, such as Acid Arrow. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Draconic bloodline, claws | While they are out, weapons in hand rest and are ready again at once afterwards. A shield does not stop the claws. Rounds count only while they are out. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Crossblooded | Two different bloodlines; two dragons are one. Their powers and spells are chosen level by level, and a lower one that is left can take the place of a higher one. One spell less known of each level, never below 0. The cantrip less has no meaning here, because all of them are always there. | `packages/rules-data/test/two-bloods.test.ts` |
| Bonuses per die from two bloods | They add up: dragon and orc make 2 more per die of that energy. | `packages/rules-data/test/two-bloods.test.ts` |
| Elemental bloodline, arcana | It is always on, and a switch that costs nothing leaves the spells as they are. Changes acid, cold, electricity, fire and sonic, also of cantrips, scrolls and wands, and what a spell does in later rounds. The spell then counts as one of that energy for everything else. What only lies on the ground or stays in an area keeps its own. | `packages/rules-data/test/two-bloods.test.ts` |
| Orc bloodline | Darkvision 60 feet. Counting as an orc and the sensitivity to light are left out: nothing in a scene tells the rules when the sun shines. Touch of Rage can be used on oneself, too. | `packages/rules-data/test/two-bloods.test.ts` |
| Freebooter | Bane and Bond last for the fight, because the rulebook gives the Bond no end. Nobody has to hear anything: whoever sees the freebooter knows who is meant. Fast Swimmer: later. | `packages/rules-data/test/ranger-archetypes.test.ts` |
| Field Operative | Our own archetype, with our own numbers. Not to be mistaken for an archetype of the rulebooks: none of them has this name. In place of Favored Enemy: a bonus on attacks (+1, +2 from level 5) and damage (+2, +4) against one enemy of any kind, for a move action. In place of Wild Empathy: skills of the town. In place of Favored Terrain: a trick of the trade. In place of Hunter's Bond: 1d6 more damage against that enemy when it is flanked or caught out. | `packages/rules-data/test/ranger-archetypes.test.ts` |
| Material components | Nobody needs any, so the sorcerer's Eschew Materials is left out: it would do nothing. | |
| Changing a known spell | Only together with the level that allows it, sorcerer 4 and every second one, bard 5 and every third one. It is offered and never asked for. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Bloodline arcana, feats and spells from level 7 on | The arcana work. The rest: later. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Protection from Evil and Good | +2 deflection and +2 on saves. The guard against control and against summoned creatures: later. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Hideous Laughter | Without the +4 on saves for creatures of another type. Later. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Favored enemies | Two tags where the rulebook has two words: an evil outsider has to be both, and evil is whoever has an evil alignment. What fits twice counts once, the highest. All kinds of the rulebook can be chosen, and whoever fits no other line of the humanoids is one of "all others". The +2 on Perception counts against whoever lies in wait, with the same dice. Knowledge without training only serves to recognise them, and a companion does not have it. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Combat style | Works in heavy armor too. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| A feat that somebody has already | Is not offered a second time, neither by a combat style or a talent nor as a feat. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Scrolls and wands of spells with several levels | The level is that of the class that casts most. The lists of bards and rangers count only if nobody else has the spell. | `packages/rules-data/test/singers-hunters-blood.test.ts` |
| Animal companions | Bird, badger, cat, dog, horse, viper and wolf. Camel, pony, dire rat and constrictor: later. The player plays them like heroes; Handle Animal and tricks are not asked for. Their feats and skills they pick by themselves. Nobody rides. | `packages/rules-data/test/hunters-bond.test.ts` |
| Animal companions that die | Back after the next night, with their name, instead of a new one after a ceremony of 24 hours. | `packages/rules-data/test/hunters-bond.test.ts` |
| Animal companions that grow | Hit dice, attack, saves, armor, scores, Evasion and Devotion by the table. The one jump in size at their 4th or 7th level, sharing spells and Multiattack from their 9th level on: later. |
| Multiattack | The feature is there for whatever creature a game gives it to: -2 instead of -5. It asks for no three natural attacks, and heroes are not offered it. | `packages/rules-data/test/handlers.test.ts` |
| Pushing after a bite | Not in the rulebook: `follow-up-push` is made like the wolf's trip. Nothing in the rulebook's content uses it. | `packages/rules-data/test/handlers.test.ts` | `packages/rules-data/test/hunters-bond.test.ts` |
| Wild Empathy | Within 30 feet. Between fights against DC 20 (unfriendly) and begins none, in a fight a full-round action against DC 25 (hostile), where the rulebook asks for about a minute. Success: calm for 1d4 hours, or until your side hurts it. One try for each animal and day. | `packages/rules-data/test/hunters-bond.test.ts`, `apps/studio/test/strike.test.ts` |
| Endurance | +4 on whatever a story marks with `endurance`. Sleeping in armor tires nobody here, so that half of the feat does nothing. | `packages/rules-data/test/hunters-bond.test.ts` |
| Favored Terrain | Counts for the whole scene, by what the scene says it is. Leaving no tracks: later. | `packages/rules-data/test/hunters-bond.test.ts` |
| Bond with Companions | Whoever has a favored enemy of the same kind gets only what is missing to the higher bonus. | `packages/rules-data/test/hunters-bond.test.ts` |
| Magic Fang | Counts for all natural weapons of the animal, not for one of them. | `packages/rules-data/test/hunters-bond.test.ts` |
| Specialist's extra slot | Only for spells of the school, on every level that can be cast. A spell of a lower level fits in as well: there is no divination of the third level yet. | `packages/rules-data/test/schools.test.ts` |
| Opposition schools | Two of them, with two slots for each of their spells. The penalty on making magic items comes with making them. The ready-made evoker has turned away from necromancy and divination. | `packages/rules-data/test/schools.test.ts` |
| Resistance of the abjurer, Physical Enhancement | Chosen once a day, outside of fights, and it stays until it is chosen anew. Before the first choice: fire, and Constitution. | `packages/rules-data/test/schools.test.ts` |
| Forewarned | Whoever always acts in the surprise round does so although they have noticed nothing. | `packages/rules-data/test/schools.test.ts` |
| Extended Illusions | Does nothing yet, because no illusion here needs concentration. | |
| Turn Undead, Command Undead | Command lasts a day for all undead, also for those without a mind. An opposed check for undead that two command: later. | `packages/rules-data/test/schools.test.ts` |
| Powers of schools from level 6 and 8 on | Later. | |
| Stinking Cloud | One new save each round for those who are not sick yet. Whoever is stays so while inside, and 1d4+1 rounds after the last one. | `packages/rules-data/test/schools.test.ts` |
| Fly | 60 feet, above the ground and everything on it. Height does not count. | `packages/rules-data/test/schools.test.ts` |
| Witch: patrons | Seven of them, with their spells of levels 2 and 4. The familiar knows them for free. A spell on a level that cannot be cast yet waits. | `packages/rules-data/test/witch.test.ts` |
| Witch: the familiar | The ones wizards have. It knows the spells; if it dies, the witch keeps what she has prepared and it is back after a night. Learning spells from other familiars is not there, scrolls are. | `packages/rules-data/test/witch.test.ts` |
| Hexes | They provoke no attacks and no armor is in their way. Left out, because nothing in a fight or on the road would come of them yet: Blight, Cauldron, Charm, Child-Scent, Coven, Disguise, Feral Speech, Nails, Poison Steep, Prehensile Hair, Scar, Swamp Hag, Tongues, Unnerve Beasts, Water Lung. | `packages/rules-data/test/witch.test.ts` |
| Evil Eye | Each of the five counts for itself, and the same one twice only once. | `packages/rules-data/test/witch.test.ts` |
| Fortune | The reroll is taken by itself, for the first attack, save or check of each round. | `packages/rules-data/test/witch.test.ts` |
| Healing (hex), Ward | The familiar carries them like a spell of touch. | `packages/rules-data/test/witch.test.ts` |
| Flight | Swimming from level 1, flying from level 5, a minute at a time. Floating down and levitating are left out. | `packages/rules-data/test/witch.test.ts` |
| Ill Omen | Every d20 counts, also initiative. A prayer to be rid of it is left out. | `packages/rules-data/test/witch.test.ts` |
| Unshakable Chill | The cold that goes on is fatigue for as long as the spell lasts. The undead and constructs feel nothing. | `packages/rules-data/test/witch.test.ts` |
| Burning Gaze | Whoever looked at somebody needs a standard action for the next one. Objects are left out. | `packages/rules-data/test/witch.test.ts` |
| Shocking Grasp | The bonus of 3 against metal armor is left out. | `packages/rules-data/test/witch.test.ts` |
| Flaming Sphere | It stands nowhere and blocks nothing. It rolls into one enemy a round, with a move action. | `packages/rules-data/test/witch.test.ts` |
| Winter Witch | The patron of vengeance is not offered: her spells at these levels are all fire, which she cannot cast. | `packages/rules-data/test/witch.test.ts` |
| Frostfoot | Never slips on ice, and ice does not slow. Walking up walls of ice is left out. | `packages/rules-data/test/witch.test.ts` |
| Frozen Caress | Only for spells of touch that hurt, and until the next turn. | `packages/rules-data/test/witch.test.ts` |
| Defiant Witch | Our own, with our own numbers: slots and known spells like a sorcerer, a brand that gives and takes, a second try for bad Will saves, a grudge against whoever withstands her. | `packages/rules-data/test/witch.test.ts` |
