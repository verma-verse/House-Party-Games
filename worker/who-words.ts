import type { Difficulty } from '../shared/who-am-i.ts';

// Server-only, curated English labels. Each pipe separates a distinct answer.
// Categories can overlap: the engine de-duplicates across all categories in a game.
const catalog: Record<string, Record<Difficulty, string>> = {
  Celebrities: {
    easy: 'Taylor Swift|Cristiano Ronaldo|Virat Kohli|Shah Rukh Khan|Rihanna|Justin Bieber|Lionel Messi|Ariana Grande|Beyoncé|Dwayne Johnson|Sachin Tendulkar|Deepika Padukone|Selena Gomez|Tom Cruise|Adele',
    medium: 'Zendaya|Shakira|Ed Sheeran|Emma Watson|Ryan Reynolds|Priyanka Chopra|Lewis Hamilton|Billie Eilish|Chris Hemsworth|Jennifer Lawrence|Lady Gaga|David Beckham|Diljit Dosanjh|Jackie Chan|Usain Bolt',
    hard: 'Meryl Streep|Cate Blanchett|Lupita Nyong’o|Rami Malek|Alicia Keys|Saoirse Ronan|Dev Patel|Penélope Cruz|Lizzo|Timothée Chalamet|Mahershala Ali|Benedict Cumberbatch|Sofia Vergara|Idris Elba|Halle Berry',
  },
  Hollywood: {
    easy: 'Tom Cruise|Brad Pitt|Angelina Jolie|Leonardo DiCaprio|Johnny Depp|Robert Downey Jr.|Will Smith|Dwayne Johnson|Emma Watson|Tom Holland|Chris Evans|Morgan Freeman|Jim Carrey|Keanu Reeves|Jackie Chan',
    medium: 'Anne Hathaway|Sandra Bullock|George Clooney|Ryan Gosling|Natalie Portman|Scarlett Johansson|Christian Bale|Hugh Jackman|Matt Damon|Mark Ruffalo|Samuel L. Jackson|Jennifer Aniston|Julia Roberts|Nicole Kidman|Kate Winslet',
    hard: 'Joaquin Phoenix|Daniel Day-Lewis|Tilda Swinton|Frances McDormand|Viola Davis|Willem Dafoe|Javier Bardem|Edward Norton|Gary Oldman|Philip Seymour Hoffman|Jessica Chastain|Ralph Fiennes|Olivia Colman|Cillian Murphy|Michael Fassbender',
  },
  'Indian Cinema': {
    easy: 'Shah Rukh Khan|Amitabh Bachchan|Salman Khan|Aamir Khan|Ranbir Kapoor|Deepika Padukone|Alia Bhatt|Akshay Kumar|Hrithik Roshan|Katrina Kaif|Rajinikanth|Prabhas|Allu Arjun|Madhuri Dixit|Kareena Kapoor',
    medium: 'Irrfan Khan|Nawazuddin Siddiqui|Ranveer Singh|Vidya Balan|Rani Mukerji|Tabu|Vicky Kaushal|Dhanush|Fahadh Faasil|Mohanlal|Mammootty|Ram Charan|Samantha Ruth Prabhu|Rashmika Mandanna|Kamal Haasan',
    hard: 'Naseeruddin Shah|Shabana Azmi|Om Puri|Konkona Sen Sharma|Pankaj Tripathi|Manoj Bajpayee|Ratna Pathak Shah|Kay Kay Menon|Vijay Sethupathi|Parvathy Thiruvothu|Suriya|Nandita Das|Anupam Kher|Radhika Apte|Raveena Tandon',
  },
  Cricketers: {
    easy: 'Virat Kohli|Sachin Tendulkar|MS Dhoni|Rohit Sharma|Jasprit Bumrah|Hardik Pandya|Ravindra Jadeja|Yuvraj Singh|Chris Gayle|AB de Villiers|Shubman Gill|Rishabh Pant|Sourav Ganguly|Rahul Dravid|Kapil Dev',
    medium: 'Ben Stokes|Joe Root|Steve Smith|David Warner|Kane Williamson|Babar Azam|Rashid Khan|Mitchell Starc|Pat Cummins|Glenn Maxwell|KL Rahul|Suryakumar Yadav|Kuldeep Yadav|Smriti Mandhana|Harmanpreet Kaur',
    hard: 'Muttiah Muralitharan|Shane Warne|Wasim Akram|Jacques Kallis|Brian Lara|Ricky Ponting|Anil Kumble|VVS Laxman|Mahela Jayawardene|Kumar Sangakkara|Dale Steyn|Curtly Ambrose|Michael Holding|Mithali Raj|Ellyse Perry',
  },
  'Other Sports': {
    easy: 'Lionel Messi|Cristiano Ronaldo|Neymar|LeBron James|Serena Williams|Roger Federer|Rafael Nadal|Novak Djokovic|Usain Bolt|PV Sindhu|Neeraj Chopra|Saina Nehwal|Michael Jordan|Tiger Woods|Muhammad Ali',
    medium: 'Kylian Mbappé|Erling Haaland|Stephen Curry|Lewis Hamilton|Max Verstappen|Simone Biles|Michael Phelps|Sunil Chhetri|Lakshya Sen|Carlos Alcaraz|Iga Świątek|Kobe Bryant|Sania Mirza|Mary Kom|Naomi Osaka',
    hard: 'Johan Cruyff|Zinedine Zidane|Luka Modrić|Ayrton Senna|Niki Lauda|Armand Duplantis|Eliud Kipchoge|Katie Ledecky|An Se-young|Tai Tzu-ying|Lin Dan|Lee Chong Wei|Allyson Felix|Megan Rapinoe|Rory McIlroy',
  },
  'Movies & TV': {
    easy: 'Titanic|Avatar|Frozen|The Lion King|Toy Story|Jurassic Park|Friends|The Office|Stranger Things|Home Alone|Dangal|3 Idiots|The Avengers|The Dark Knight|Finding Nemo',
    medium: 'Interstellar|Inception|The Matrix|The Truman Show|The Shawshank Redemption|Breaking Bad|Modern Family|The Big Bang Theory|Money Heist|Parasite|La La Land|Barbie|Oppenheimer|Lagaan|Zindagi Na Milegi Dobara',
    hard: 'Whiplash|The Prestige|Arrival|There Will Be Blood|No Country for Old Men|The Grand Budapest Hotel|Eternal Sunshine of the Spotless Mind|Bojack Horseman|Severance|The Wire|The Sopranos|Memento|A Separation|The Lunchbox|Andhadhun',
  },
  'Fictional Characters': {
    easy: 'Harry Potter|Hermione Granger|Sherlock Holmes|Cinderella|Snow White|Aladdin|Pinocchio|Winnie the Pooh|Mickey Mouse|Mr. Bean|Mario|Elsa|Simba|Tarzan|Shrek',
    medium: 'Jack Sparrow|Indiana Jones|James Bond|Luke Skywalker|Darth Vader|Frodo Baggins|Gandalf|Katniss Everdeen|Willy Wonka|Peter Pan|Mary Poppins|Rapunzel|Paddington Bear|Mulan|Forrest Gump',
    hard: 'Atticus Finch|Jay Gatsby|Elizabeth Bennet|Hercule Poirot|Tom Sawyer|Don Quixote|Jean Valjean|Dorian Gray|Raskolnikov|Captain Nemo|Scout Finch|Heathcliff|Miss Havisham|Santiago|Sancho Panza',
  },
  Superheroes: {
    easy: 'Spider-Man|Batman|Superman|Iron Man|Captain America|Thor|The Hulk|Wonder Woman|Black Panther|The Flash|Aquaman|Doctor Strange|Deadpool|Wolverine|Ant-Man',
    medium: 'Black Widow|Hawkeye|Green Lantern|Scarlet Witch|Vision|Captain Marvel|Star-Lord|Rocket Raccoon|Groot|Shang-Chi|Falcon|Winter Soldier|Daredevil|Luke Cage|Storm',
    hard: 'Moon Knight|Silver Surfer|Martian Manhunter|Zatanna|Blue Beetle|Booster Gold|She-Hulk|Mister Fantastic|Invisible Woman|Nightcrawler|Constantine|Raven|Cyborg|Jessica Jones|Iron Fist',
  },
  'Music Artists': {
    easy: 'Taylor Swift|Justin Bieber|Ed Sheeran|Beyoncé|Rihanna|Adele|Bruno Mars|Arijit Singh|Shreya Ghoshal|A. R. Rahman|Michael Jackson|Elvis Presley|Lady Gaga|Ariana Grande|Shakira',
    medium: 'Coldplay|Imagine Dragons|Dua Lipa|The Weeknd|Harry Styles|Billie Eilish|Post Malone|Sia|Eminem|Linkin Park|Queen|Sonu Nigam|Lata Mangeshkar|Asha Bhosle|Sunidhi Chauhan',
    hard: 'Nina Simone|David Bowie|Prince|Stevie Wonder|Aretha Franklin|Joni Mitchell|Miles Davis|Louis Armstrong|Björk|Leonard Cohen|Bob Dylan|Ravi Shankar|Kishore Kumar|Jagjit Singh|M. S. Subbulakshmi',
  },
  'Historical Figures': {
    easy: 'Mahatma Gandhi|Albert Einstein|Isaac Newton|Mother Teresa|Abraham Lincoln|Nelson Mandela|Napoleon Bonaparte|William Shakespeare|Leonardo da Vinci|Christopher Columbus|Alexander the Great|Julius Caesar|Rani Lakshmibai|Bhagat Singh|Subhas Chandra Bose',
    medium: 'Marie Curie|Charles Darwin|Galileo Galilei|Martin Luther King Jr.|Florence Nightingale|Sardar Vallabhbhai Patel|B. R. Ambedkar|Chanakya|Ashoka|Akbar|Queen Victoria|Cleopatra|Winston Churchill|Ada Lovelace|Nikola Tesla',
    hard: 'Ibn Battuta|Hatshepsut|Genghis Khan|Hypatia|Srinivasa Ramanujan|Harriet Tubman|Joan of Arc|Socrates|Confucius|Catherine the Great|Boudica|Hannibal|Alan Turing|Guglielmo Marconi|Rabindranath Tagore',
  },
  Countries: {
    easy: 'India|United States|United Kingdom|France|China|Japan|Russia|Canada|Australia|Italy|Germany|Brazil|Spain|South Korea|South Africa',
    medium: 'Thailand|Vietnam|Indonesia|Malaysia|Singapore|Argentina|Egypt|Greece|Turkey|Mexico|New Zealand|Sweden|Norway|Portugal|Netherlands',
    hard: 'Uzbekistan|Madagascar|Estonia|Latvia|Slovenia|Uruguay|Paraguay|Ecuador|Mongolia|Bhutan|Iceland|Namibia|Senegal|Bolivia|Kyrgyzstan',
  },
  'Cities & Landmarks': {
    easy: 'Taj Mahal|Eiffel Tower|Great Wall of China|Statue of Liberty|Big Ben|Bengaluru|Mumbai|Delhi|London|Paris|Dubai|New York|Tokyo|Rome|Burj Khalifa',
    medium: 'Sydney Opera House|Colosseum|Machu Picchu|Petra|Angkor Wat|Golden Gate Bridge|Singapore|Amsterdam|Prague|Venice|Istanbul|Cape Town|Mecca|Agra|Jaipur',
    hard: 'Sagrada Familia|Hagia Sophia|Alhambra|Bran Castle|Potala Palace|Mount Rushmore|Chichen Itza|Acropolis of Athens|Borobudur|Mont Saint-Michel|Tallinn|Samarkand|Valparaíso|Reykjavík|Meteora',
  },
  Animals: {
    easy: 'Dog|Cat|Elephant|Lion|Tiger|Monkey|Horse|Cow|Rabbit|Bear|Giraffe|Zebra|Kangaroo|Crocodile|Penguin',
    medium: 'Octopus|Dolphin|Sloth|Meerkat|Hedgehog|Chameleon|Ostrich|Koala|Rhinoceros|Hippopotamus|Cheetah|Orangutan|Flamingo|Platypus|Peacock',
    hard: 'Axolotl|Capybara|Narwhal|Wombat|Pangolin|Aardvark|Quokka|Okapi|Fennec Fox|Komodo Dragon|Tarsier|Wolverine|Caracal|Cassowary|Armadillo',
  },
  'Food & Drink': {
    easy: 'Pizza|Burger|Biryani|Dosa|Idli|Sandwich|Ice Cream|Chocolate|French Fries|Pasta|Tea|Coffee|Samosa|Popcorn|Mango',
    medium: 'Sushi|Tacos|Falafel|Hummus|Lasagne|Croissant|Risotto|Ramen|Gulab Jamun|Pani Puri|Paneer Tikka|Momos|Pav Bhaji|Avocado|Tiramisu',
    hard: 'Shakshuka|Bibimbap|Kimchi|Gnocchi|Focaccia|Ceviche|Paella|Baba Ganoush|Baklava|Ratatouille|Pho|Dhokla|Kimchi Jjigae|Crème Brûlée|Börek',
  },
  Objects: {
    easy: 'Chair|Table|Umbrella|Toothbrush|Mirror|Television|Pillow|Bottle|Clock|Camera|Spoon|Scissors|Pen|Book|Backpack',
    medium: 'Compass|Telescope|Binoculars|Stapler|Harmonica|Thermometer|Corkscrew|Typewriter|Flashlight|Ladder|Microscope|Sewing Machine|Projector|Calculator|Hourglass',
    hard: 'Gyroscope|Sextant|Metronome|Periscope|Abacus|Anemometer|Barometer|Caliper|Astrolabe|Kaleidoscope|Gramophone|Oscilloscope|Sundial|Hygrometer|Spectrometer',
  },
  Professions: {
    easy: 'Doctor|Teacher|Engineer|Chef|Pilot|Police Officer|Farmer|Actor|Singer|Driver|Nurse|Dentist|Firefighter|Lawyer|Painter',
    medium: 'Architect|Photographer|Journalist|Electrician|Plumber|Veterinarian|Astronaut|Librarian|Mechanic|Therapist|Choreographer|Software Developer|Paramedic|Tattoo Artist|Fashion Designer',
    hard: 'Cartographer|Archaeologist|Actuary|Sommelier|Forensic Scientist|Marine Biologist|Meteorologist|Anthropologist|Genealogist|Neurosurgeon|Speech Therapist|Conservationist|Geologist|Archivist|Perfumer',
  },
  'Brands & Technology': {
    easy: 'Apple|Samsung|Google|Microsoft|Netflix|Amazon|Instagram|WhatsApp|YouTube|Nike|Adidas|Coca-Cola|McDonald’s|Spotify|Tesla',
    medium: 'Sony|Nintendo|PlayStation|GitHub|Lenovo|Dell|Intel|Nvidia|Starbucks|Red Bull|Lego|IKEA|Adobe|Canva|LinkedIn',
    hard: 'Raspberry Pi|Arduino|Docker|Kubernetes|Linux|Firefox|Cloudflare|Qualcomm|ASML|ARM|Bosch|Duolingo|Fujifilm|Garmin|Shopify',
  },
  'Anime & Cartoons': {
    easy: 'Doraemon|Shin Chan|Pikachu|SpongeBob SquarePants|Tom and Jerry|Bugs Bunny|Snoopy|Scooby-Doo|Motu Patlu|Ben 10|Popeye|Donald Duck|Goofy|Nobita|Garfield',
    medium: 'Naruto Uzumaki|Monkey D. Luffy|Son Goku|Vegeta|Sailor Moon|Ash Ketchum|Tanjiro Kamado|Totoro|Aang|Sasuke Uchiha|Gojo Satoru|Looney Tunes|Megamind|Dexter|The Powerpuff Girls',
    hard: 'Light Yagami|Lelouch Lamperouge|Violet Evergarden|Edward Elric|Spike Spiegel|Rintaro Okabe|Kenshin Himura|Motoko Kusanagi|Inuyasha|Shigeo Kageyama|Reigen Arataka|Shoto Todoroki|Kakashi Hatake|Nausicaä|Gon Freecss',
  },
  'Science & Nature': {
    easy: 'Sun|Moon|Earth|Mars|Rain|Snow|Cloud|Rainbow|Volcano|Mountain|River|Ocean|Lightning|Magnet|Desert',
    medium: 'Saturn|Jupiter|Comet|Black Hole|Earthquake|Tornado|Glacier|Aurora|Coral Reef|Photosynthesis|Gravity|Dinosaur|Molecule|DNA|Electricity',
    hard: 'Quasar|Neutron Star|Boson|Supernova|Tsunami|Plate Tectonics|Bioluminescence|Quantum Entanglement|Osmosis|Isotope|Entropy|Mitochondria|Nebula|Permafrost|Redshift',
  },
  Transport: {
    easy: 'Car|Bus|Train|Bicycle|Motorcycle|Airplane|Boat|Truck|Helicopter|Scooter|Taxi|Submarine|Rickshaw|Metro|Tractor',
    medium: 'Tram|Skateboard|Canoe|Yacht|Ferry|Gondola|Hot Air Balloon|Ambulance|Fire Engine|Bullet Train|Cable Car|Jet Ski|Monorail|Sailboat|Hovercraft',
    hard: 'Funicular|Maglev|Catamaran|Hydrofoil|Segway|Autogyro|Amphibious Vehicle|Trolleybus|Tuk-Tuk|Icebreaker|Zeppelin|Glider|Sno-Cat|Barge|Dhow',
  },
  Mythology: {
    easy: 'Zeus|Poseidon|Hercules|Thor|Odin|Athena|Medusa|Hanuman|Ganesha|Krishna|Arjuna|Ravana|Hades|Apollo|Aphrodite',
    medium: 'Achilles|Odysseus|Perseus|Hera|Artemis|Hermes|Loki|Freya|Brahma|Saraswati|Vishnu|Shiva|Karna|Bhima|Atlas',
    hard: 'Prometheus|Icarus|Daedalus|Orpheus|Eurydice|Theseus|Cassandra|Circe|Narcissus|Fenrir|Jormungandr|Anubis|Osiris|Gilgamesh|Enkidu',
  },
  'Sports & Games': {
    easy: 'Cricket|Football|Badminton|Tennis|Basketball|Chess|Table Tennis|Swimming|Volleyball|Hockey|Boxing|Golf|Cycling|Running|Wrestling',
    medium: 'Squash|Archery|Fencing|Darts|Billiards|Baseball|Rugby|Surfing|Skating|Bowling|Weightlifting|Rowing|Gymnastics|Rock Climbing|Karate',
    hard: 'Curling|Biathlon|Pentathlon|Decathlon|Water Polo|Polo|Sepak Takraw|Pickleball|Orienteering|Luge|Bobsleigh|Handball|Lacrosse|Hurling|Korfball',
  },
};

export const normalizeWord = (word: string) => word.normalize('NFKC').toLocaleLowerCase('en').trim().replace(/\s+/g, ' ');
export const WORD_BANK = Object.fromEntries(Object.entries(catalog).map(([category, levels]) =>
  [category, Object.fromEntries(Object.entries(levels).map(([level, words]) => [level, words.split('|').map(w => w.trim())]))]
)) as Record<string, Record<Difficulty, string[]>>;

export function availableWords(category: string, difficulty: Difficulty, used: Set<string>): string[] {
  if (!Object.hasOwn(WORD_BANK, category)) return [];
  return WORD_BANK[category][difficulty].filter(word => !used.has(normalizeWord(word)));
}
export function availableCategories(difficulty: Difficulty, used: Set<string>): string[] {
  return Object.keys(WORD_BANK).filter(c => availableWords(c, difficulty, used).length > 0);
}
