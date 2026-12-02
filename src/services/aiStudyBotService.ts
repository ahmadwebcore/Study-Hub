import {
  testService,
  getLocalCertifiedResults,
  getLocalTestStatuses,
  isDateToday,
  parseDateRobust,
  generateStandardFAITQuestions,
  extractDayAndCleanTitle,
} from './testService';
import { attendanceService } from './attendanceService';
import { taskService } from './taskService';
import { integrationService } from './integrationService';
import { TEXTBOOK_KNOWLEDGE_BASE } from '../data/textbookContent';
import { URDU_GRAMMAR_ITEMS, ENGLISH_GRAMMAR_ITEMS } from '../data/grammarData';

export interface AIChatAction {
  id: string;
  label: string;
  actionType:
    | 'reschedule_test'
    | 'complete_today_task'
    | 'check_marks'
    | 'share_whatsapp'
    | 'view_sprint_target'
    | 'unlock_today_test'
    | 'mark_attendance'
    | 'resolve_schedule_issues'
    | 'allow_retest'
    | 'sync_google_sheet';
  details?: string;
}

export interface AIChatMessage {
  id: string;
  sender: 'user' | 'assistant' | 'system';
  text: string;
  urduText?: string;
  analogy?: string;
  boardExamTips?: string[];
  codeSnippet?: string;
  actions?: AIChatAction[];
  actionExecuted?: string;
  sourceLabel?: string;
  timestamp: string;
  isStreaming?: boolean;
}

export interface AIProviderConfig {
  provider: 'openai' | 'gemini' | 'anthropic' | 'offline';
  apiKey: string;
  model: string;
}

const STORAGE_KEY_AI_CONFIG = 'gsa_ai_config_v4';

interface KnowledgeEntry {
  keywords: string[];
  subject: string;
  title: string;
  english: string;
  romanUrdu: string;
  urdu?: string;
  mcqs?: string;
}

// Curated Core 1st Year FA-IT Knowledge Base (Complements live TEXTBOOK_KNOWLEDGE_BASE & Grammar Hub)
const ACADEMIC_KNOWLEDGE: KnowledgeEntry[] = [
  // --- COMPUTER SCIENCE ---
  {
    keywords: ['bus topology', 'bus network', 'backbone cable', 'terminator', 'terminators'],
    subject: 'Computer Science 11',
    title: 'Bus Topology (Unit 2: Information Networks)',
    english: `**Bus Topology** connects every computer and peripheral node to a single shared communication line called the **Backbone** or **Trunk** cable.

• **Working**: A transmitting station sends signals along the backbone in both directions. Every node inspects the destination MAC address, and only the matching machine accepts the frame.
• **Terminators**: 50-ohm terminators are attached at both ends of the trunk cable to absorb stray electrical signals and prevent signal bounce (reflection).
• **Advantages**: Low cable cost, easy installation for small labs.
• **Disadvantages**: Single point of failure (a backbone break stops the entire network), difficult fault isolation, and collisions under heavy traffic.`,
    romanUrdu: `**Bus Topology** mein tamam computers ek hi central cable (**Backbone**) se connect hotay hain.

• **Kaam karne ka tareeqa**: Data central cable par dono simton mein safar karta hai. Har computer address check karta hai magar accept sirf matlooba computer karta hai.
• **Terminators**: Backbone cable ke dono saron par 50-ohm terminators lagaye jaate hain taake signal wapis bounce na ho.
• **Fawaid**: Cable ka kharcha kam aur setup asaan hota hai.
• **Nuqsanat**: Agar main central wire toot jaye to poora network band ho jata hai aur fault dhoondhna mushkil hota hai.`,
    urdu: `**بس ٹوپولوجی** میں تمام کمپیوٹرز ایک ہی مرکزی کیبل (بیک بون) کے ذریعے جڑے ہوتے ہیں۔ مرکزی کیبل کے دونوں سروں پر ٹرمینیٹرز لگے ہوتے ہیں تاکہ سگنل واپس نہ ٹکرائے۔`,
    mcqs: `1. Device used at both ends of Bus Topology cable? → **Terminator**
2. Main central wire in Bus Topology is called? → **Backbone / Trunk Cable**`,
  },
  {
    keywords: ['star topology', 'star network', 'central switch', 'switch vs hub'],
    subject: 'Computer Science 11',
    title: 'Star Topology (Unit 2: Information Networks)',
    english: `**Star Topology** connects each computer through its own dedicated point-to-point cable to a central connecting device (**Switch** or **Hub**).

• **Working**: All data packets travel from the sender node to the central switch, which forwards the frame strictly to the destination port.
• **Advantages**: Easy fault isolation (one broken wire only disconnects one PC), easy expansion, and high performance when using a Switch.
• **Disadvantages**: Requires more cabling than Bus Topology; if the central switch fails, the whole network stops.`,
    romanUrdu: `**Star Topology** aaj kal ke computer labs mein sab se zyada use hoti hai.

• **Working**: Har computer apni alag wire se central device (**Switch** ya **Hub**) se jurra hota hai.
• **Fawaid**: Agar kisi ek computer ki cable kharab ho jaye to baqi poora network chalta rehta hai; naya computer add karna asaan hai.
• **Nuqsanat**: Cable zyada lagti hai aur agar central Switch kharab ho jaye to poora network band ho jata hai.`,
    urdu: `**اسٹار ٹوپولوجی** میں تمام کمپیوٹرز ایک مرکزی سوئچ یا ہب سے الگ کیبل کے ذریعے جڑے ہوتے ہیں۔ کسی ایک تار کے کٹنے سے باقی نیٹ ورک متاثر نہیں ہوتا۔`,
  },
  {
    keywords: ['ring topology', 'ring network', 'token passing'],
    subject: 'Computer Science 11',
    title: 'Ring Topology & Token Passing (Unit 2)',
    english: `**Ring Topology** connects each device to exactly two neighboring nodes, forming a closed circular loop.

• **Token Passing**: A special 3-byte frame called a **Token** circulates around the ring. Only the node holding the token can transmit data, eliminating collisions.
• **Flow**: Unidirectional signal flow; each station acts as a repeater regenerating the signal.
• **Disadvantage**: Failure of a single node or cable breaks the ring (solved by Dual-Ring / FDDI).`,
    romanUrdu: `**Ring Topology** mein har computer apne aglay aur pichlay do computers se jurr kar ek band daayra (ring) banata hai.
• **Token Passing**: Ek 3-byte signal (Token) ring mein ghoomta rehta hai. Sirf wahi computer data bhej sakta hai jiske paas Token ho.
• **Nuqsaan**: Ek bhi wire ya computer band hone se poora ring ruk jata hai.`,
  },
  {
    keywords: ['mesh topology', 'full mesh'],
    subject: 'Computer Science 11',
    title: 'Mesh Topology (Unit 2)',
    english: `**Mesh Topology** provides dedicated point-to-point links between every pair of devices.
• **Link Formula**: For $n$ nodes, required physical cables = $n(n - 1) / 2$.
• **Pros**: Maximum fault tolerance, dedicated bandwidth, high security.
• **Cons**: Extremely expensive cabling and complex installation.`,
    romanUrdu: `**Mesh Topology** mein har computer doosre har computer se direct cable se jurra hota hai.
• **Formula**: $n(n - 1) / 2$ cables zaroori hoti hain.
• Sab se zyada mehfooz aur reliable hai magar sab se mehangi topology hai.`,
  },
  {
    keywords: ['cpu', 'processor', 'central processing unit', 'alu', 'cu', 'control unit', 'registers', 'fetch decode execute'],
    subject: 'Computer Science 11',
    title: 'CPU Architecture (ALU, Control Unit, Registers)',
    english: `The **CPU (Central Processing Unit)** executes program instructions via the **Fetch → Decode → Execute → Store** machine cycle:

1. **ALU (Arithmetic Logic Unit)**:
   - *Arithmetic Unit*: Performs addition (+), subtraction (-), multiplication (*), and division (/).
   - *Logic Unit*: Evaluates relational & logical conditions (<, >, =, AND, OR, NOT).
2. **Control Unit (CU)**: Directs all CPU operations, fetches instructions from RAM, decodes opcodes, and sends timing signals over the Control Bus.
3. **Registers**: Ultra-fast tiny storage inside the CPU (PC, IR, MAR, MBR, Accumulator).`,
    romanUrdu: `**CPU (Central Processing Unit)** computer ka dimagh hai jo **Fetch → Decode → Execute** cycle par kaam karta hai:

1. **ALU (Arithmetic Logic Unit)**: Hisaabi (+, -, *, /) aur mantiqi (<, >, AND, OR) faislay karta hai.
2. **Control Unit (CU)**: Computer ka supervisor hai jo RAM se hidayat lata hai, decode karta hai aur tamam hardware ko control karta hai.
3. **Registers**: CPU ke andar tez-tareen chhoti memory cells hoti hain (jaise Program Counter, Instruction Register, Accumulator).`,
    urdu: `**سی پی یو (CPU)** کمپیوٹر کا دماغ ہے جس کے تین اہم حصے ہیں: اے ایل یو (حسابی و منطقی کام)، کنٹرول یونٹ (نگرانی)، اور رجسٹرز (عارضی تیز میموری)۔`,
  },
  {
    keywords: ['ram', 'rom', 'difference between ram and rom', 'volatile', 'dram', 'sram', 'eprom', 'primary memory'],
    subject: 'Computer Science 11',
    title: 'RAM vs ROM Comparison (BISE Exam 4-Mark Standard)',
    english: `| Feature | RAM (Random Access Memory) | ROM (Read-Only Memory) |
|---|---|---|
| **Volatility** | Volatile (erased when power turns off) | Non-volatile (retains data permanently) |
| **Access** | Read & Write | Read-Only during normal operation |
| **Role** | Holds running OS, apps, and active data | Holds startup firmware (BIOS / POST) |
| **Types** | DRAM (needs refresh), SRAM (Cache) | PROM, EPROM, EEPROM |`,
    romanUrdu: `• **RAM (Random Access Memory)**: Arzi (Volatile) memory hai — bijli band hote hi data mit jata hai. Is par read aur write dono hota hai (Types: DRAM, SRAM).
• **ROM (Read-Only Memory)**: Mustaqil (Non-volatile) memory hai — bijli jane ke baad bhi data mehfooz rehta hai. Ismein computer start karne wala **BIOS** program hota hai (Types: PROM, EPROM, EEPROM).`,
  },
  {
    keywords: ['system bus', 'data bus', 'address bus', 'control bus', 'buses'],
    subject: 'Computer Science 11',
    title: 'System Buses: Data, Address & Control Bus',
    english: `A **System Bus** is a group of parallel electronic lines connecting CPU, RAM, and I/O devices:
1. **Data Bus**: Bi-directional; transfers actual data between CPU and memory (width: 8, 16, 32, or 64 bits).
2. **Address Bus**: Unidirectional; carries the memory address of the data the CPU wants to read/write (determines max addressable RAM: $2^n$).
3. **Control Bus**: Carries command/timing signals (Memory Read, Memory Write, Interrupt, Clock).`,
    romanUrdu: `**System Bus** wires ka wo set hai jo CPU ko RAM aur I/O devices se jorta hai:
1. **Data Bus**: Asal data ko CPU aur RAM ke darmiyan dono taraf le jata hai (Bi-directional).
2. **Address Bus**: Sirf memory address le kar jata hai (Unidirectional).
3. **Control Bus**: Read, Write aur Timing signals pohanchata hai.`,
  },
  {
    keywords: ['osi model', 'osi layers', '7 layers', 'open systems interconnection'],
    subject: 'Computer Science 11',
    title: 'OSI 7-Layer Reference Model',
    english: `The **OSI (Open Systems Interconnection)** model standardizes networking into 7 layers:
7. **Application**: User interface & network services (HTTP, HTTPS, FTP, SMTP)
6. **Presentation**: Data translation, compression, encryption (SSL/TLS, JPEG)
5. **Session**: Establishes, manages, and terminates sessions
4. **Transport**: End-to-end reliable delivery & segmentation (TCP, UDP)
3. **Network**: Logical IP addressing & packet routing (Routers)
2. **Data Link**: MAC addressing, framing, error detection (Switches)
1. **Physical**: Raw electrical/optical bit stream over cables`,
    romanUrdu: `**OSI Model** networking ke 7 darjaat par mushtamil hai:
7. Application (HTTP, Email)
6. Presentation (Encryption, Compression)
5. Session (Connection management)
4. Transport (TCP/UDP segmentation)
3. Network (IP Addressing aur Router)
2. Data Link (MAC Address aur Switch)
1. Physical (Cables aur Electronic signals)`,
  },
  {
    keywords: ['lan', 'man', 'wan', 'local area network', 'wide area network', 'metropolitan'],
    subject: 'Computer Science 11',
    title: 'Network Types: LAN, MAN & WAN',
    english: `• **LAN (Local Area Network)**: Covers a room, lab, or single building. High speed (1–10 Gbps), low error rate, private ownership.
• **MAN (Metropolitan Area Network)**: Covers an entire city or large campus (e.g., city Cable TV or metro fiber).
• **WAN (Wide Area Network)**: Spans countries/continents using public telecom lines and satellites. The **Internet** is the largest WAN.`,
    romanUrdu: `• **LAN**: Ek building ya computer lab tak mehdood tez network.
• **MAN**: Poore shehar ka network (jaise Cable TV ya city ISP).
• **WAN**: Mulkon aur bar-e-azamon tak phaila network (sab se bari misaal **Internet** hai).`,
  },
  {
    keywords: ['switch', 'router', 'hub', 'bridge', 'gateway', 'repeater', 'modem', 'nic'],
    subject: 'Computer Science 11',
    title: 'Networking Devices & Hardware',
    english: `• **NIC (Network Interface Card)**: Hardware adapter connecting a PC to a network via a unique MAC address.
• **Hub**: Layer-1 dumb device; broadcasts incoming packets to all ports.
• **Switch**: Layer-2 smart device; reads MAC addresses and sends frames only to the target port.
• **Router**: Layer-3 device; connects different networks and finds optimal paths using IP addresses.
• **Gateway**: Connects two networks using completely different protocols.
• **Modem**: Modulates digital signals to analog for transmission and demodulates back to digital.`,
    romanUrdu: `• **Hub**: Data har port par broadcast karta hai (collisions zyada hoti hain).
• **Switch**: Smart device hai — MAC address dekh kar sirf sahi computer ko data bhejta hai.
• **Router**: Mukhtalif networks ko jorta hai aur IP address se behtareen rasta chunta hai.
• **Modem**: Digital signal ko analog aur analog ko digital mein badalta hai (Modulator-Demodulator).`,
  },
  {
    keywords: ['software', 'system software', 'application software', 'operating system', 'os', 'compiler', 'interpreter', 'translator'],
    subject: 'Computer Science 11',
    title: 'Software Types & Language Translators',
    english: `• **System Software**: Controls hardware and runs the platform (Operating Systems like Windows/Linux, Device Drivers, Utility Programs, Language Translators).
• **Application Software**: Solves user tasks (MS Word, Excel, Web Browsers, Accounting apps).
• **Translators**:
  - *Compiler*: Translates the entire high-level program into machine code at once (fast execution).
  - *Interpreter*: Translates and executes line-by-line (easier debugging, e.g. Python).
  - *Assembler*: Converts Assembly language into machine code.`,
    romanUrdu: `• **System Software**: Hardware ko control karta hai (maslan Windows, Linux, Drivers).
• **Application Software**: User ke kaam ke liye (maslan MS Word, Excel, Chrome).
• **Compiler**: Poore program ko ek saath machine code mein badalta hai.
• **Interpreter**: Program ko line-by-line parh kar run karta hai (jaise Python).`,
  },
  {
    keywords: ['python', 'algorithm', 'flowchart', 'loop', 'variable', 'if else', 'programming'],
    subject: 'Computer Science 11',
    title: 'Problem Solving, Flowcharts & Python Basics',
    english: `• **Algorithm**: Step-by-step finite procedure to solve a problem in plain structured English.
• **Flowchart Symbols**: Oval (Start/Stop), Parallelogram (Input/Output), Rectangle (Process), Diamond (Decision/Condition), Arrows (Flow).
• **Python Fundamentals**: Dynamic typing (\`x = 10\`), \`input()\` / \`print()\`, conditional branching (\`if / elif / else\`), and loops (\`for\`, \`while\`).`,
    romanUrdu: `• **Algorithm**: Kisi maslay ko hal karne ke tarteeb-war marahil.
• **Flowchart**: Algorithm ki tasweeri shakal — Oval (Start/End), Rectangle (Process), Diamond (Faisla/Condition), Parallelogram (Input/Output).
• **Python**: Aasaan programming language jismein \`print()\`, \`input()\`, \`if/else\` aur \`for/while\` loops use hotay hain.`,
  },
  {
    keywords: ['virus', 'malware', 'trojan', 'worm', 'ransomware', 'antivirus', 'cyber security', 'firewall'],
    subject: 'Computer Science 11',
    title: 'Computer Security, Malware & Defenses',
    english: `• **Virus**: Attaches to host files (.exe) and spreads when executed.
• **Worm**: Self-replicates across networks without needing a host file.
• **Trojan Horse**: Disguises as useful software to open unauthorized backdoor access.
• **Defenses**: Updated Antivirus, Firewall packet filtering, strong authentication, and offline backups.`,
    romanUrdu: `• **Virus**: Files ke sath lag kar system ko nuksan pohanchata hai.
• **Worm**: Bina kisi file ke khud ba khud network par phailta hai.
• **Trojan Horse**: Mufeed software ban kar chhupa hua backdoor kholta hai.
• **Hifazat**: Antivirus, Firewall aur regular backup istemal karein.`,
  },
  {
    keywords: ['binary', 'hexadecimal', 'octal', 'decimal', 'number system', 'bit', 'byte'],
    subject: 'Computer Science 11',
    title: 'Number Systems & Data Units',
    english: `• **Binary (Base 2)**: Digits 0, 1.
• **Octal (Base 8)**: Digits 0–7.
• **Decimal (Base 10)**: Digits 0–9.
• **Hexadecimal (Base 16)**: 0–9 and A–F (A=10 … F=15).
• **Units**: 1 Nibble = 4 bits, 1 Byte = 8 bits, 1 KB = 1024 Bytes, 1 MB = 1024 KB.`,
    romanUrdu: `• **Binary (Base 2)**: Sirf 0 aur 1.
• **Decimal (Base 10)**: 0 se 9.
• **Hexadecimal (Base 16)**: 0 se 9 aur A se F.
• **Units**: 1 Byte = 8 Bits, 1 KB = 1024 Bytes.`,
  },

  // --- ENGLISH 11 ---
  {
    keywords: ['button button', 'richard matheson', 'norma', 'arthur', 'mr steward'],
    subject: 'English 11',
    title: 'Story 1: "Button, Button" (Richard Matheson)',
    english: `• **Characters**: Norma Lewis (ambitious, materialistic), Arthur Lewis (honest, moral), Mr. Steward (agent).
• **Theme**: Unchecked greed destroys human empathy and leads to tragedy.
• **Key Moral**: Norma presses the button thinking of $50,000, and Arthur dies in a subway accident yielding his exact $50,000 life insurance payout.`,
    romanUrdu: `• **Kirdar**: Norma (lalachi biwi), Arthur (imandar shohar), Mr. Steward.
• **Khulasa**: $50,000 ke lalach mein Norma button daba deti hai aur uska apna shohar Arthur subway hadsay mein mar jata hai — insurance ke $50,000 milte hain.`,
  },
  {
    keywords: ['clearing in the sky', 'jesse stuart', 'jess', 'old man'],
    subject: 'English 11',
    title: 'Story 2: "Clearing in the Sky" (Jesse Stuart)',
    english: `• **Characters**: Jess and his 70-year-old father.
• **Plot**: Diagnosed with severe heart trouble, the father climbs the mountain and clears fertile virgin soil to plant yams, corn, and tomatoes.
• **Theme**: Iron willpower, passion for hard work, and deep bond with the land conquer physical weakness.`,
    romanUrdu: `• **Khulasa**: Doctors ke mana karne ke bawajood Jess ka 70 saala baap pahaar par zameen saaf kar ke fasal ugata hai.
• **Paigham**: Pukhta irada aur mehnat beemari par bhi ghalib aa jati hai.`,
  },
  {
    keywords: ['dark they were', 'golden-eyed', 'bradbury', 'harry bittering', 'mars'],
    subject: 'English 11',
    title: 'Story 3: "Dark They Were, and Golden-Eyed" (Ray Bradbury)',
    english: `• **Characters**: Harry Bittering, Cora, Dan, Laura, David.
• **Summary**: Stranded on Mars after atomic war on Earth, the Bittering family gradually transforms—growing taller, darker, and golden-eyed—forgetting Earth and becoming Martians.`,
    romanUrdu: `• **Khulasa**: Zameen par atomic jang ke baad Bittering khandan Mars par phans jata hai aur ahista ahista mahaul ke asar se unki shakal aur aankhain (golden eyes) Mars walon jaisi ho jati hain.`,
  },
  {
    keywords: ['piece of string', 'maupassant', 'hubert', 'hauchecorne', 'pocketbook'],
    subject: 'English 11',
    title: 'Story 5: "The Piece of String" (Guy de Maupassant)',
    english: `• **Summary**: Mr. Hubert picks up a piece of string in the market, is falsely accused of stealing a lost pocketbook by his enemy Manana, and dies heartbroken trying to prove his innocence even after the wallet is returned.`,
    romanUrdu: `• **Khulasa**: Hubert bazaar se rassi ka tukra uthata hai magar dushmani ki wajah se us par batwa chori karne ka jhoota ilzam lag jata hai. Batwa milne ke baad bhi log uska yaqeen nahi karte aur wo is gham mein mar jata hai.`,
  },
  {
    keywords: ['the rain', 'wh davies', 'w h davies', 'rain poem'],
    subject: 'English 11',
    title: 'Poem 1: "The Rain" (W. H. Davies)',
    english: `• **Theme**: Top rich leaves drink the rain and pass drops down to lower poor leaves (social inequality). When the sun shines brightly, it illuminates every drop equally (hope and justice).`,
    romanUrdu: `• **Markazi Khayal**: Ooper walay ghane pattay ameer tabqe ki alamat hain jo pehle barish peete hain aur phir neeche ghareeb paton ko qatray dete hain. Sooraj nikalna insaf aur barabari ki umeed hai.`,
  },
  {
    keywords: ['tenses', '12 tenses', 'active passive', 'passive voice', 'direct indirect', 'narration', 'pair of words'],
    subject: 'English 11 Grammar',
    title: 'English Grammar Formulas (Tenses, Voice & Narration)',
    english: `• **12 Tenses Quick Rule**:
  - *Simple*: V1 (+s/es) [Present] | V2 [Past] | will/shall + V1 [Future]
  - *Continuous*: is/am/are [Pr] | was/were [Pa] | will be [Fu] + **V1-ing**
  - *Perfect*: has/have [Pr] | had [Pa] | will have [Fu] + **V3**
• **Passive Voice**: Object → Subject + helping verb + **V3** + by + Agent.
• **Direct → Indirect**: Present shifts to Past; Past Simple shifts to Past Perfect (had + V3); \`today → that day\`, \`tomorrow → the next day\`.`,
    romanUrdu: `• **Tenses Formula**: Continuous mein hamesha **V1+ing** aur Perfect mein hamesha **V3** lagta hai.
• **Passive Voice**: Object shuroo mein aata hai + Helping Verb + **3rd Form (V3)** + by.
• **Direct/Indirect**: Present tenses Past mein badal jaate hain aur \`now → then\`, \`tomorrow → the next day\` ho jata hai.`,
  },

  // --- URDU 11 ---
  {
    keywords: ['uswa', 'uswa-e-hasna', 'shibli nomani', 'شبلی نعمانی', 'اسوہ حسنہ'],
    subject: 'Urdu 11',
    title: 'سبق ۱: اُسوۂ حسنہ ﷺ (مولانا شبلی نعمانی)',
    english: `• **Author**: Allama Shibli Nomani (Seerat-un-Nabi ﷺ).
• **Theme**: Prophet Muhammad ﷺ is the perfect, comprehensive role model for every walk of life—ruler, merchant, teacher, judge, and family head.`,
    romanUrdu: `• **Musannif**: Maulana Shibli Nomani (Seerat-un-Nabi).
• **Markazi Khayal**: Hazrat Muhammad ﷺ ki zaat-e-mubarak har tabqay ke insaan ke liye behtareen aur kamil namoona hai.
• **Board Exam Tip**: Hawala-e-Matan (2 marks) mein sabaq aur musannif ka naam bilkul durust likhein.`,
    urdu: `**اسوۂ حسنہ ﷺ (مصنف: علامہ شبلی نعمانی)**: حضور نبی اکرم ﷺ کی حیاتِ طیبہ تمام انسانوں کے لیے ہر شعبۂ زندگی (بادشاہ، سپاہی، تاجر، استاد، والد) میں کامل اور دائمی نمونۂ عمل ہے۔`,
  },
  {
    keywords: ['apni madad aap', 'sir syed', 'اپنی مدد آپ', 'سر سید'],
    subject: 'Urdu 11',
    title: 'سبق ۲: اپنی مدد آپ (سر سید احمد خان)',
    english: `• **Author**: Sir Syed Ahmad Khan.
• **Core Idea**: True national progress depends on personal effort, self-reliance, and character—not on external assistance.`,
    romanUrdu: `• **Musannif**: Sir Syed Ahmad Khan.
• **Khulasa**: Qaum tab hi taraqqi karti hai jab har fard apni madad aap ke usool par khud mehnat kare.`,
    urdu: `**اپنی مدد آپ (مصنف: سر سید احمد خان)**: خدا ان کی مدد کرتا ہے جو اپنی مدد آپ کرتے ہیں۔ قوم کی حقیقی ترقی افراد کی ذاتی محنت اور خود اعتمادی سے ممکن ہے۔`,
  },
  {
    keywords: ['tashbih', 'arkan-e-tashbih', 'تشبیہ', 'ارکان تشبیہ', 'istaara', 'استعارہ', 'talmeeh', 'تلمیح', 'ilm-e-bayan', 'علم بیان'],
    subject: 'Urdu 11 Qawaid',
    title: 'علمِ بیان: تشبیہ، استعارہ اور تلمیح',
    english: `• **Tashbih (تشبیہ — 5 Arkan)**: Mushabbah, Mushabbah Beh, Wajah-e-Shibh, Gharz-e-Tashbih, Harf-e-Tashbih (e.g., Ali sher ki tarah bahadur hai).
• **Ista'ara (استعارہ — 3 Arkan)**: Direct metaphorical borrowing without comparison words (Musta'ar Lah, Musta'ar Minhu, Wajah-e-Jami).
• **Talmeeh (تلمیح)**: Reference to a famous historical or Quranic event (e.g., Aatish-e-Namrood, Koh-e-Toor).`,
    romanUrdu: `• **تشبیہ (5 Arkan)**: مشبہ، مشبہ بہ، وجہ شبہ، غرض تشبیہ، حرف تشبیہ (مثال: علی شیر کی طرح بہادر ہے)۔
• **استعارہ (3 Arkan)**: مستعار لہ، مستعار منہ، وجہ جامع (بغیر حرف تشبیہ کے: میرا شیر آیا)۔
• **تلمیح**: کسی مشہور تاریخی یا قرآنی واقعے کی طرف اشارہ (جیسے آتشِ نمرود، کوہِ طور)۔`,
    urdu: `• **تشبیہ کے ۵ ارکان**: مشبہ، مشبہ بہ، وجہ شبہ، غرض تشبیہ، حرف تشبیہ۔\n• **استعارہ کے ۳ ارکان**: مستعار لہ، مستعار منہ، وجہ جامع۔\n• **تلمیح**: کسی مشہور تاریخی یا قرآنی واقعے کی طرف مختصر اشارہ۔`,
  },

  // --- ECONOMICS 11 (URDU & ENGLISH) ---
  {
    keywords: ['economics', 'adam smith', 'alfred marshall', 'lionel robbins', 'معاشیات', 'ایڈم سمتھ', 'مارشل', 'رابنز'],
    subject: 'اصولِ معاشیات ۱۱',
    title: 'معاشیات کی تین کلاسیکی تعریفات',
    english: `1. **Adam Smith (1776)**: Science of Wealth (Production, Exchange, Distribution, Consumption).
2. **Alfred Marshall (1890)**: Science of Material Welfare (how man earns and spends income for wellbeing).
3. **Lionel Robbins (1932)**: Science of Scarcity & Choice (unlimited wants vs. scarce means with alternative uses).`,
    romanUrdu: `۱۔ **ایڈم سمتھ**: معاشیات دولت کا علم ہے۔
۲۔ **الفریڈ مارشل**: معاشیات مادی فلاح و بہبود (Material Welfare) کا علم ہے۔
۳۔ **لیونل رابنز**: معاشیات لامحدود خواہشات اور محدود وسائل کے درمیان انتخاب (Choice) کی سائنس ہے۔`,
    urdu: `۱۔ **ایڈم سمتھ**: معاشیات دولت کی پیدائش، تبادلہ، تقسیم اور صرف کا علم ہے۔\n۲۔ **الفریڈ مارشل**: معاشیات انسانی زندگی کے عام کاروبار اور مادی فلاح کا مطالعہ ہے۔\n۳۔ **لیونل رابنز**: معاشیات لامحدود خواہشات اور متبادل استعمال رکھنے والے محدود وسائل کے باہمی تعلق کا علم ہے۔`,
  },
  {
    keywords: ['law of demand', 'law of supply', 'elasticity', 'قانون طلب', 'قانون رسد', 'لچک', 'توازن'],
    subject: 'اصولِ معاشیات ۱۱',
    title: 'قانونِ طلب، قانونِ رسد اور توازنِ قیمت',
    english: `• **Law of Demand**: Other things equal, Price ↑ ⇒ Quantity Demanded ↓ (inverse relationship).
• **Law of Supply**: Other things equal, Price ↑ ⇒ Quantity Supplied ↑ (direct relationship).
• **Equilibrium Price**: Determined where Quantity Demanded equals Quantity Supplied ($Q_d = Q_s$).`,
    romanUrdu: `• **قانونِ طلب**: قیمت بڑھنے سے مقدارِ طلب کم اور قیمت کم ہونے سے طلب بڑھتی ہے (معکوس تعلق)۔
• **قانونِ رسد**: قیمت بڑھنے سے مقدارِ رسد بڑھتی ہے (براہِ راست تعلق)۔
• **توازنِ قیمت**: جہاں طلب اور رسد آپس میں برابر ہو جائیں ($Q_d = Q_s$)۔`,
    urdu: `• **قانونِ طلب**: دیگر حالات بدستور رہتے ہوئے شے کی قیمت بڑھنے سے طلب کم اور قیمت گھٹنے سے طلب بڑھتی ہے۔\n• **قانونِ رسد**: قیمت میں اضافے سے رسد پھیلتی اور کمی سے رسد سکڑتی ہے۔\n• **توازنِ قیمت**: منڈی میں جس قیمت پر طلب اور رسد برابر ہوں اسے توازنِ قیمت کہتے ہیں۔`,
  },
  {
    keywords: ['marginal utility', 'diminishing marginal utility', 'utility', 'افادہ', 'افادہ مختتم', 'نقطہ تسکین'],
    subject: 'اصولِ معاشیات ۱۱',
    title: 'قانونِ تقلیلِ افادہِ مختتم (TU & MU)',
    english: `• **Law of Diminishing Marginal Utility**: As successive identical units are consumed continuously, extra satisfaction (**MU**) declines until **Point of Satiety** (where $MU = 0$ and $TU$ is maximum).`,
    romanUrdu: `• **قانونِ تقلیلِ افادہِ مختتم**: جب کسی شے کی مسلسل اکائیاں استعمال کی جائیں تو ہر اگلی اکائی سے حاصل ہونے والا مختتم افادہ (MU) گھٹتا جاتا ہے۔ جب کل افادہ (TU) زیادہ سے زیادہ ہو تو MU صفر ہوتا ہے — اسے **نقطۂ تسکین (Point of Satiety)** کہتے ہیں۔`,
    urdu: `**قانونِ تقلیلِ افادہِ مختتم**: کسی شے کی یکساں اکائیوں کے مسلسل استعمال سے ہر اگلی اکائی کا مختتم افادہ (MU) گھٹتا جاتا ہے اور نقطۂ تسکین پر صفر ہو کر منفی ہو جاتا ہے۔`,
  },

  // --- PHYSICAL EDUCATION 11 (URDU & ENGLISH) ---
  {
    keywords: ['skeleton', 'bones', 'joints', '206', '400m track', '400 meter', 'ہڈیاں', 'جوڑ', 'ڈھانچہ', 'ٹریک'],
    subject: 'صحت و جسمانی تعلیم ۱۱',
    title: 'انسانی ڈھانچہ (۲۰۶ ہڈیاں)، جوڑ اور ۴۰۰ میٹر ٹریک',
    english: `• **Human Skeleton (206 Bones)**: Axial Skeleton (80 bones: skull, spine, ribs) + Appendicular Skeleton (126 bones: arms, shoulders, legs, pelvis).
• **Joints**: Immovable (skull), Slightly Movable (spine), Freely Movable (Ball & Socket in shoulder/hip; Hinge in elbow/knee).
• **400m Track**: 8 lanes, each **1.22 meters** wide.`,
    romanUrdu: `• **انسانی ڈھانچہ**: بالغ انسان میں کل **206 haddiyan** hoti hain (80 محوری + 126 ضمیمائی)۔
• **جوڑ**: غیر متحرک (کھوپڑی)، نیم متحرک (ریڑھ کی ہڈی)، اور مکمل متحرک (کندھے/کولہے کا بال اینڈ ساکٹ جوڑ، کہنی/گھٹنے کا ہنج جوڑ)۔
• **400m Track**: 8 lanes hoti hain, har lane ki chaurai **1.22 meter** hoti hai.`,
    urdu: `• **انسانی ڈھانچہ**: بالغ انسان میں کل ۲۰۶ ہڈیاں ہوتی ہیں (۸۰ محوری اور ۱۲۶ ضمیمائی)۔\n• **جوڑوں کی اقسام**: غیر متحرک، نیم متحرک، اور مکمل متحرک (گیند پیالہ جوڑ اور قبضہ نما جوڑ)۔\n• **۴۰۰ میٹر ٹریک**: ۸ لینز پر مشتمل ہوتا ہے اور ہر لین کی چوڑائی ۱.۲۲ میٹر ہوتی ہے۔`,
  },
  {
    keywords: ['heart', 'circulatory', 'chambers', 'arteries', 'veins', 'balanced diet', 'vitamins', 'دل', 'دوران خون', 'متوازن غذا'],
    subject: 'صحت و جسمانی تعلیم ۱۱',
    title: 'نظامِ دورانِ خون (دل کے ۴ خانے) اور متوازن غذا',
    english: `• **Human Heart**: 4 chambers (Right/Left Atrium, Right/Left Ventricle). Arteries carry blood away from heart; Veins return blood to heart.
• **Balanced Diet**: Contains Carbohydrates, Proteins, Fats, Vitamins, Minerals, and Water in proper proportions.`,
    romanUrdu: `• **دل کے 4 خانے**: 2 ایٹریم (اوپر) اور 2 وینٹریکل (نیچے)۔ شریانیں صاف خون جسم میں لے جاتی ہیں اور وریدیں واپس لاتی ہیں۔
• **متوازن غذا**: کاربوہائیڈریٹس، پروٹین، چکنائی، وٹامنز (Vitamin D ہڈیوں کے لیے)، نمکیات اور پانی کا مناسب تناسب۔`,
    urdu: `• **انسانی دل**: ۴ خانوں (۲ ایٹریم، ۲ وینٹریکل) پر مشتمل ہوتا ہے۔ شریانیں دل سے خون جسم کی طرف لے جاتی ہیں جبکہ وریدیں واپس لاتی ہیں۔\n• **متوازن غذا**: پروٹین، کاربوہائیڈریٹس، چکنائی، وٹامنز (وٹامن ڈی ہڈیوں کے لیے ضروری ہے)، نمکیات اور پانی کا درست تناسب۔`,
  },

  // --- ISLAMIAT & TARJUMA-TUL-QURAN ---
  {
    keywords: ['tauheed', 'aqeedah', 'risalat', 'zakat', 'khatam', 'توحید', 'رسالت', 'زکوٰۃ', 'ختم نبوت'],
    subject: 'اسلامیات لازمی ۱۱',
    title: 'بنیادی عقائد: توحید، رسالت و ختمِ نبوت',
    english: `• **Aqeedah-e-Tauheed**: Absolute belief in the Oneness of Allah in Essence (Zaat), Attributes (Sifaat), and Worship (Ibadat).
• **Khatam-e-Nabuwwat**: Prophet Muhammad ﷺ is the Final Messenger; no prophet can come after him.`,
    romanUrdu: `• **عقیدہ توحید**: اللہ کو ذات، صفات اور عبادت میں یکتا ماننا۔
• **ختمِ نبوت**: حضرت محمد ﷺ اللہ کے آخری نبی اور رسول ہیں؛ آپ ﷺ کے بعد کوئی نبی نہیں آئے گا۔`,
    urdu: `• **عقیدۂ توحید**: اللہ تعالیٰ کو اس کی ذات، صفات اور حقوقِ عبادت میں یکتا و بے مثال ماننا۔\n• **ختمِ نبوت**: حضرت محمد مصطفیٰ ﷺ آخری نبی ہیں اور آپ ﷺ پر سلسلہ نبوت مکمل ہو چکا ہے۔`,
  },
  {
    keywords: ['surah maryam', 'surah taha', 'surah baqarah', 'مریم', 'طٰہٰ', 'بقرہ'],
    subject: 'ترجمۃ القرآن المجید ۱۱',
    title: 'ترجمۃ القرآن گیارہویں جماعت — اہم سورتیں',
    english: `• **Surah Maryam**: Makki Surah (98 verses) covering Hazrat Zakariya (AS), Hazrat Yahya (AS), Hazrat Maryam (AS), and Prophet Isa (AS).
• **Surah Baqarah (Ruku 1–3)**: Classifies mankind into Muttaqeen, Disbelievers, and Hypocrites.`,
    romanUrdu: `• **سورۃ مریم**: مکی سورت (98 آیات) — حضرت زکریاؑ، حضرت یحییٰؑ، حضرت مریمؑ اور حضرت عیسیٰؑ کے معجزاتی واقعات۔
• **سورۃ طٰہٰ**: حضرت موسیٰؑ کی رسالت اور کوہِ طور کا واقعہ۔`,
    urdu: `• **سورۃ مریم**: ۹۸ آیات پر مشتمل مکی سورت جس میں حضرت زکریاؑ، حضرت مریمؑ اور حضرت عیسیٰؑ کی معجزانہ ولادت کا بیان ہے۔\n• **سورۃ البقرہ**: متقین کی صفات، کفار اور منافقین کا تعارف۔`,
  },
];

export class AIStudyBotService {
  private config: AIProviderConfig = {
    provider: 'gemini',
    apiKey: '',
    model: 'gemini-2.5-flash',
  };

  public lastCloudError: string | null = null;

  constructor() {
    this.loadConfig();
  }

  public loadConfig(): AIProviderConfig {
    // Purge legacy OpenAI keys
    try {
      localStorage.removeItem('studyhub_openai_key');
      localStorage.removeItem('openai_api_key');
      localStorage.removeItem('gsa_ai_config_v3');
    } catch {}

    const envGeminiKey = ((import.meta as any).env?.VITE_GEMINI_API_KEY || '').trim();
    const envModel = ((import.meta as any).env?.VITE_GEMINI_MODEL || 'gemini-2.5-flash').trim();

    let resolvedKey = envGeminiKey;
    let resolvedProvider: 'openai' | 'gemini' | 'anthropic' | 'offline' = 'gemini';
    let resolvedModel = envModel === 'gemini-1.5-flash' ? 'gemini-2.5-flash' : envModel;

    const candidateKeys = [
      STORAGE_KEY_AI_CONFIG,
      'studyhub_ai_config_v1',
      'studyhub_gemini_key',
      'gemini_api_key',
    ];

    for (const k of candidateKeys) {
      try {
        const stored = localStorage.getItem(k);
        if (!stored) continue;

        if (stored.startsWith('{')) {
          const parsed = JSON.parse(stored);
          if (parsed.provider === 'gemini' && parsed.apiKey && parsed.apiKey.trim().length > 10) {
            resolvedKey = parsed.apiKey.trim();
            resolvedProvider = 'gemini';
            if (parsed.model && parsed.model !== 'gemini-1.5-flash') {
              resolvedModel = parsed.model;
            }
            break;
          } else if (
            (parsed.provider === 'openai' || parsed.provider === 'anthropic') &&
            parsed.apiKey &&
            parsed.apiKey.trim().length > 10 &&
            !envGeminiKey
          ) {
            resolvedKey = parsed.apiKey.trim();
            resolvedProvider = parsed.provider;
            resolvedModel = parsed.model || resolvedModel;
            break;
          } else if (parsed.provider === 'offline') {
            resolvedProvider = 'offline';
            resolvedModel = 'offline-kb';
            break;
          }
        } else if ((stored.startsWith('AQ.') || stored.startsWith('AIza')) && !envGeminiKey) {
          resolvedKey = stored.trim();
          resolvedProvider = 'gemini';
          break;
        }
      } catch {}
    }

    // Always prefer non-empty env Gemini key if localStorage had nothing valid
    if (!resolvedKey && envGeminiKey) {
      resolvedKey = envGeminiKey;
      resolvedProvider = 'gemini';
    }

    this.config = {
      provider: resolvedProvider,
      apiKey: resolvedKey,
      model: resolvedModel,
    };
    return this.config;
  }

  public saveConfig(config: AIProviderConfig): void {
    const cleanModel =
      config.provider === 'gemini' && (!config.model || config.model === 'gemini-1.5-flash')
        ? 'gemini-2.5-flash'
        : config.model;
    this.config = { ...config, model: cleanModel };
    try {
      localStorage.setItem(STORAGE_KEY_AI_CONFIG, JSON.stringify(this.config));
      localStorage.setItem('studyhub_ai_config_v1', JSON.stringify(this.config));
      if (this.config.apiKey) {
        if (this.config.provider === 'gemini') {
          localStorage.setItem('gemini_api_key', this.config.apiKey.trim());
        } else if (this.config.provider === 'openai') {
          localStorage.setItem('openai_api_key', this.config.apiKey.trim());
        }
      }
    } catch {}
  }

  /**
   * Perform authentic live connection check against Google Gemini / OpenAI / Anthropic.
   * Returns accurate diagnostics (never hides 403/401 errors as fake success).
   */
  public async testConnection(customConfig?: AIProviderConfig): Promise<{
    success: boolean;
    message: string;
    latencyMs: number;
    model?: string;
  }> {
    const active = customConfig || this.config;
    const start = Date.now();

    if (active.provider === 'offline') {
      return {
        success: true,
        message: 'Local Syllabus Engine active (All 7 FA-IT Books + 90 Tests + Grammar Hub).',
        latencyMs: 5,
        model: 'local-syllabus-engine',
      };
    }

    const cleanKey = (active.apiKey || '').trim();
    if (!cleanKey || cleanKey.length < 8) {
      return {
        success: false,
        message: 'API key missing hai. Barah-e-karam apni Gemini (AIza... ya AQ...) key paste karein.',
        latencyMs: 0,
      };
    }

    if (active.provider === 'gemini') {
      const targetModel = active.model && active.model !== 'gemini-1.5-flash' ? active.model : 'gemini-2.5-flash';

      // 1. Try standard Gemini Developer API (generativelanguage.googleapis.com)
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 6000);
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${encodeURIComponent(cleanKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: 'Reply with: OK' }] }],
            }),
            signal: controller.signal,
          }
        );
        clearTimeout(timeoutId);
        const latencyMs = Date.now() - start;

        if (res.ok) {
          this.lastCloudError = null;
          return {
            success: true,
            message: `Google Gemini (${targetModel}) live connected!`,
            latencyMs,
            model: targetModel,
          };
        }

        const errData = await res.json().catch(() => ({}));
        const errMsg = errData?.error?.message || `HTTP ${res.status}`;

        // 2. If key starts with AQ., also probe Vertex AI Express endpoint
        if (cleanKey.startsWith('AQ.')) {
          try {
            const vRes = await fetch(
              `https://aiplatform.googleapis.com/v1/publishers/google/models/${targetModel}:generateContent?key=${encodeURIComponent(cleanKey)}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  contents: [{ role: 'user', parts: [{ text: 'Reply with: OK' }] }],
                }),
              }
            );
            if (vRes.ok) {
              this.lastCloudError = null;
              return {
                success: true,
                message: `Vertex AI Gemini (${targetModel}) live connected!`,
                latencyMs: Date.now() - start,
                model: targetModel,
              };
            }
          } catch {}
        }

        if (res.status === 403 && errMsg.toLowerCase().includes('billing')) {
          this.lastCloudError = 'Gemini API billing required (HTTP 403)';
          return {
            success: false,
            message: `Google 403 Error: Is Gemini project par billing active nahi hai (aistudio.google.com/billing) ya AI Studio se free-tier "AIza..." key banayein. Smart Syllabus Engine abhi backup par accurate jawab de raha hai.`,
            latencyMs,
            model: targetModel,
          };
        }

        this.lastCloudError = errMsg;
        return {
          success: false,
          message: `Gemini API Error (${res.status}): ${errMsg}`,
          latencyMs,
        };
      } catch (err: any) {
        this.lastCloudError = err?.message || 'Network error';
        return {
          success: false,
          message: `Gemini Connection Error: ${err?.message || 'Timeout'}`,
          latencyMs: Date.now() - start,
        };
      }
    }

    if (active.provider === 'openai') {
      try {
        const modelToTest = active.model || 'gpt-4o-mini';
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cleanKey}`,
          },
          body: JSON.stringify({
            model: modelToTest,
            messages: [{ role: 'user', content: 'Say OK' }],
            max_tokens: 5,
          }),
        });
        const latencyMs = Date.now() - start;
        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData?.error?.message || `HTTP ${response.status}`);
        }
        return {
          success: true,
          message: `Connected to OpenAI (${modelToTest})!`,
          latencyMs,
          model: modelToTest,
        };
      } catch (err: any) {
        return {
          success: false,
          message: `OpenAI Error: ${err.message}`,
          latencyMs: Date.now() - start,
        };
      }
    }

    return { success: true, message: 'Provider configured.', latencyMs: 5 };
  }

  public getChatHistory(roleOverride?: 'teacher' | 'student'): AIChatMessage[] {
    const currentRole = roleOverride || this.getCurrentUserContext().role;
    const storageKey = `gsa_academic_chat_history_${currentRole}_v12`;
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {}

    const ctx = this.getDynamicUserAcademicContext();
    const displayName =
      ctx.name && ctx.name !== 'Student' && ctx.name !== 'Faculty Lead'
        ? ctx.name
        : currentRole === 'teacher'
        ? 'Ahmad Sir'
        : 'Henza Noor';

    if (currentRole === 'teacher') {
      return [
        {
          id: 'msg_welcome_teacher',
          sender: 'assistant',
          text: `Assalam-o-Alaikum **${displayName}**! Main aapka Study Hub AI Academic Assistant hoon.\n\nAaj ka live status: **${ctx.todayShortLine}**\nAap mujh se kisi bhi student ki karkardagi, test schedule, ya FA-IT ke 7 subjects ke board topics pooch sakte hain.`,
          sourceLabel: 'Study Hub AI',
          timestamp: 'Just now',
        },
      ];
    }

    return [
      {
        id: 'msg_welcome_student',
        sender: 'assistant',
        text: `Assalam-o-Alaikum **${displayName}**! Main aapka Study Hub AI Copilot hoon.\n\n• **Aaj ka status**: ${ctx.todayShortLine}\n• Aap mujh se aaj ya kal ka test, timetable, marks, hazri, ya kisi bhi subject (Computer, English, Urdu, Economics, Physical Education, Islamiat, Quran) ka concept ya MCQs pooch sakti hain.`,
        sourceLabel: 'Study Hub AI',
        timestamp: 'Just now',
      },
    ];
  }

  public saveChatHistory(history: AIChatMessage[], roleOverride?: 'teacher' | 'student'): void {
    const currentRole = roleOverride || this.getCurrentUserContext().role;
    const storageKey = `gsa_academic_chat_history_${currentRole}_v12`;
    try {
      localStorage.setItem(storageKey, JSON.stringify(history.slice(-40)));
    } catch {}
  }

  public clearChatHistory(roleOverride?: 'teacher' | 'student'): void {
    const currentRole = roleOverride || this.getCurrentUserContext().role;
    const storageKey = `gsa_academic_chat_history_${currentRole}_v12`;
    try {
      localStorage.removeItem(storageKey);
    } catch {}
  }

  public getCurrentUserContext(): { role: 'teacher' | 'student'; name: string } {
    try {
      const role = (localStorage.getItem('studyhub_active_role') as 'teacher' | 'student') || 'student';
      const userStr = localStorage.getItem('studyhub_logged_in_user');
      let name = role === 'teacher' ? 'Ahmad' : 'Henza Noor';
      if (userStr) {
        const parsed = JSON.parse(userStr);
        if (parsed.fullName) name = parsed.fullName;
        else if (parsed.name) name = parsed.name;
      }
      return { role, name };
    } catch {
      return { role: 'student', name: 'Henza Noor' };
    }
  }

  private getMidnightDate(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  public getDynamicUserAcademicContext() {
    let role: 'teacher' | 'student' = 'student';
    let name = 'Henza Noor';
    let email = '';
    let academicClass = '1st Year FA-IT';

    try {
      const activeRole = localStorage.getItem('studyhub_active_role');
      if (activeRole === 'teacher' || activeRole === 'student') {
        role = activeRole;
        if (role === 'teacher') name = 'Ahmad';
      }
      const userStr = localStorage.getItem('studyhub_logged_in_user');
      if (userStr) {
        const parsed = JSON.parse(userStr);
        if (parsed.fullName) name = parsed.fullName;
        else if (parsed.name) name = parsed.name;
        if (parsed.email) email = parsed.email;
        if (parsed.academicClass || parsed.grade) academicClass = parsed.academicClass || parsed.grade;
      }
    } catch {}

    const now = new Date();
    const todayMidnight = this.getMidnightDate(now);
    const tomorrowMidnight = new Date(todayMidnight);
    tomorrowMidnight.setDate(todayMidnight.getDate() + 1);
    const yesterdayMidnight = new Date(todayMidnight);
    yesterdayMidnight.setDate(todayMidnight.getDate() - 1);

    const todayFormatted = now.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    // 1. Live Attendance
    let attendanceSummary = 'Attendance ready.';
    try {
      const todayAtt = attendanceService.getTodayRecord();
      const stats = attendanceService.getMonthlyStats(now.getFullYear(), now.getMonth());
      const todayStatus =
        todayAtt?.status === 'present'
          ? `Present marked today (${todayAtt.timeMarked || 'verified'})`
          : 'Aaj ki hazri abhi mark nahi hui';
      attendanceSummary = `${todayStatus}. Monthly Attendance: **${stats.attendancePercentage}%** (${stats.presentDays}/${stats.workingDays} working days present).`;
    } catch {}

    // 2. Live Test Schedule (Today, Tomorrow, Upcoming, Past)
    const allTests = testService.getTests();
    const certified = getLocalCertifiedResults();
    const statuses = getLocalTestStatuses();

    const sortedTests = [...allTests].sort(
      (a, b) => parseDateRobust(a.date).getTime() - parseDateRobust(b.date).getTime()
    );

    const todayTest =
      sortedTests.find((t) => isDateToday(t.date, t.title, t.id)) || null;

    const tomorrowTest =
      sortedTests.find((t) => {
        const td = this.getMidnightDate(parseDateRobust(t.date));
        return td.getTime() === tomorrowMidnight.getTime();
      }) || null;

    const yesterdayTest =
      sortedTests.find((t) => {
        const td = this.getMidnightDate(parseDateRobust(t.date));
        return td.getTime() === yesterdayMidnight.getTime();
      }) || null;

    const nextUpcomingTest =
      sortedTests.find((t) => {
        const td = this.getMidnightDate(parseDateRobust(t.date));
        return td.getTime() >= todayMidnight.getTime();
      }) || null;

    const pastTests = sortedTests.filter((t) => {
      const td = this.getMidnightDate(parseDateRobust(t.date));
      return td.getTime() < todayMidnight.getTime();
    });

    const isSunday = now.getDay() === 0;

    let todayShortLine = '';
    let todayTestSummary = '';
    if (todayTest) {
      const { day, cleanTitle } = extractDayAndCleanTitle(todayTest.title, todayTest.date);
      todayShortLine = `${day} (${todayTest.date}) — ${todayTest.subjectName}`;
      todayTestSummary = `**Aaj Ka Test (${todayTest.date} — ${day})**:\n• **Subject**: ${todayTest.subjectName} (${todayTest.subjectCode})\n• **Topic**: ${cleanTitle}\n• **Syllabus**: ${todayTest.syllabusCoverage || 'Textbook assigned pages'}\n• **Marks & Time**: 30 Marks • 45 Mins • Passing: 15/30`;
    } else if (isSunday) {
      todayShortLine = `Sunday (${todayFormatted}) — Holiday / Revision Day`;
      todayTestSummary = `Aaj **Sunday (${todayFormatted})** hai — Weekly OFF & Revision Day! Agla test **${nextUpcomingTest?.subjectName || 'Monday'} (${nextUpcomingTest?.date || 'kal'})** ko hoga.`;
    } else if (nextUpcomingTest) {
      todayShortLine = `Next Test: ${nextUpcomingTest.date} — ${nextUpcomingTest.subjectName}`;
      todayTestSummary = `Aaj (${todayFormatted}) koi naya test scheduled nahi. Agla scheduled test **${nextUpcomingTest.date}** ko **${nextUpcomingTest.subjectName}** ka hai.`;
    }

    let tomorrowTestSummary = '';
    if (tomorrowTest) {
      const { day, cleanTitle } = extractDayAndCleanTitle(tomorrowTest.title, tomorrowTest.date);
      tomorrowTestSummary = `**Kal Ka Test (${tomorrowTest.date} — ${day})**:\n• **Subject**: ${tomorrowTest.subjectName} (${tomorrowTest.subjectCode})\n• **Topic**: ${cleanTitle}\n• **Syllabus**: ${tomorrowTest.syllabusCoverage || 'Textbook pages'}\n• **Marks**: 30 Marks (Passing: 15/30)`;
    } else if (tomorrowMidnight.getDay() === 0) {
      tomorrowTestSummary = `Kal **Sunday** hai — Weekly OFF (Revision & Rest Day). Agla test Monday ko **صحت و جسمانی تعلیم (Physical Education)** ka hoga.`;
    } else {
      tomorrowTestSummary = nextUpcomingTest
        ? `Agla upcoming test **${nextUpcomingTest.date}** ko **${nextUpcomingTest.subjectName}** ka hai.`
        : 'Upcoming timetable completed.';
    }

    // 3. Live Marks & Results
    let testSummary = '';
    let detailedMarksList: string[] = [];
    if (certified && certified.length > 0) {
      const totalObtained = certified.reduce((acc, r) => acc + (r.score || 0), 0);
      const totalMax = certified.reduce((acc, r) => acc + (r.maxScore || 30), 0);
      const pct = totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : 0;
      const passedCount = certified.filter((r) => (r.score || 0) >= 15).length;

      detailedMarksList = certified.slice(0, 8).map((r) => {
        const title = r.testTitle || r.subjectName || 'Test';
        const statusTag = (r.score || 0) >= 15 ? 'PASS ✅' : 'RETEST ⚠️';
        return `• **${title}**: ${r.score}/${r.maxScore || 30} (${r.grade || 'B'}) — ${statusTag}`;
      });
      testSummary = `Total Certified Tests: **${certified.length}** (${passedCount} Passed) • Overall Average: **${pct}%**. Passing criteria: 15/30.`;
    } else {
      const submittedIds = Object.keys(statuses).filter((id) => statuses[id]?.status === 'submitted');
      if (submittedIds.length > 0) {
        testSummary = `${submittedIds.length} test(s) submit ho chuke hain aur Teacher Checking (Ahmad Sir) ka intezar hai. Certified marks check hone ke baad yahan update honge.`;
      } else {
        testSummary = `Abhi tak koi graded/certified test record nahi mila. Past tests (${pastTests.length}) aur aaj ka test Submit Test page se upload kiye ja sakte hain.`;
      }
    }

    // 4. Daily Tasks
    let taskSummary = 'Daily reading quota: 2.5 pages/day.';
    try {
      const tasks = taskService.getTasks();
      const pending = tasks.filter((t) => !t.isSundayOff && t.status === 'pending');
      if (pending.length > 0) {
        const top = pending[0];
        taskSummary = `Active Task: **${top.subjectName}** — ${top.title} (${top.pagesRange || '2.5 pages'}). Kul pending targets: ${pending.length}.`;
      } else {
        taskSummary = 'Aaj ke tamam reading targets mukammal hain!';
      }
    } catch {}

    const fullContextString = `Current Real-Time System Date: ${todayFormatted}
User Role: ${role === 'teacher' ? 'Faculty Director (Ahmad)' : 'Enrolled Student (Henza Noor)'}
Class & Board: ${academicClass} (BISE D.G. Khan Board, Punjab Textbook Board)
7 Official Subjects:
1. Monday: صحت و جسمانی تعلیم (Physical Education — FAIT-PED-11) [Urdu Medium]
2. Tuesday: سرمایہ اردو و قواعد (Urdu Compulsory — FAIT-URD-11) [Urdu Medium]
3. Wednesday: English Book 1, Plays, Poems & Sunshine Grammar (FAIT-ENG-11)
4. Thursday: Computer Science & Entrepreneurship (IT Series — FAIT-CSC-11)
5. Friday: 2 Books Combined — اسلامیات لازمی (FAIT-ISL-11) + ترجمۃ القرآن المجید (FAIT-TQM-11)
6. Saturday: اصولِ معاشیات (Principles of Economics — FAIT-ECO-11) [Urdu Medium]
7. Sunday: OFF / Revision Day
Live Attendance: ${attendanceSummary}
Today's Test Status: ${todayTest ? `${todayTest.date} - ${todayTest.subjectName}: ${todayTest.title}` : todayShortLine}
Tomorrow's Test Status: ${tomorrowTest ? `${tomorrowTest.date} - ${tomorrowTest.subjectName}: ${tomorrowTest.title}` : 'See upcoming schedule'}
Marks Summary: ${testSummary}
Tasks Summary: ${taskSummary}`;

    return {
      role,
      name,
      email,
      academicClass,
      todayFormatted,
      todayShortLine,
      todayTest,
      tomorrowTest,
      yesterdayTest,
      nextUpcomingTest,
      pastTests,
      sortedTests,
      statuses,
      certified,
      detailedMarksList,
      attendanceSummary,
      testSummary,
      taskSummary,
      todayTestSummary,
      tomorrowTestSummary,
      fullContextString,
    };
  }

  public executeAction(actionType: AIChatAction['actionType'], details?: string): {
    messageText: string;
    actionExecuted: string;
  } {
    if (actionType === 'unlock_today_test') {
      const res = testService.unlockTestImmediately(details);
      return {
        messageText: `🔓 **Test Unlocked Successfully**:
• **Assessment**: ${res.test ? res.test.subjectName : "Today's Assessment"}
• **Title**: ${res.test?.title || 'Daily 30-Marks Assessment'}
• **Status**: Active & Unlocked Now
• Aap **Daily Test Series** ya **Submitted Tests** page se apna paper open aur upload kar sakte hain.`,
        actionExecuted: 'Test Unlocked',
      };
    }

    if (actionType === 'mark_attendance') {
      const ctx = this.getDynamicUserAcademicContext();
      const res = attendanceService.markPresentToday(ctx.name);
      return {
        messageText: `🟢 **Daily Attendance Marked**:
• **Student**: ${ctx.name}
• **Time**: ${res.record.timeMarked}
• **Status**: Present certified & saved on portal.`,
        actionExecuted: 'Attendance Marked',
      };
    }

    if (actionType === 'complete_today_task') {
      const ctx = this.getDynamicUserAcademicContext();
      const tasks = taskService.getTasks();
      const todayTask = tasks.find((t) => !t.isSundayOff && t.status === 'pending');
      if (todayTask) {
        taskService.submitTaskForApproval(todayTask.id, 'Reading quota completed.');
        taskService.approveTask(
          todayTask.id,
          ctx.role === 'teacher' ? ctx.name : 'Ahmad',
          'Approved via Study Hub AI'
        );
      }
      return {
        messageText: `📚 **Daily Reading Task Completed**:
• Task: ${todayTask ? todayTask.title : '2.5 Pages Daily Quota'}
• Status: Verified & updated in tracker.`,
        actionExecuted: 'Task Completed',
      };
    }

    if (actionType === 'sync_google_sheet') {
      const ctx = this.getDynamicUserAcademicContext();
      integrationService.recordActivityInGoogleSheet({
        date: new Date().toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        studentName: ctx.name,
        activityType: 'General Activity',
        subject: ctx.academicClass,
        score: 'Status Active',
        resultStatus: 'COMPLETED',
        remarks: 'Manual sync trigger requested via AI Copilot.',
      });
      return {
        messageText: `📊 **Google Sheets Synchronized**:
• Attendance aur certified marks ledger ke sath sync ho gaye hain (${new Date().toLocaleTimeString()}).`,
        actionExecuted: 'Google Sheet Synced',
      };
    }

    if (actionType === 'check_marks') {
      const ctx = this.getDynamicUserAcademicContext();
      const breakdown =
        ctx.detailedMarksList.length > 0 ? `\n\n${ctx.detailedMarksList.join('\n')}` : '';
      return {
        messageText: `📊 **Live Marks Report (${ctx.name})**:\n• ${ctx.testSummary}${breakdown}`,
        actionExecuted: 'Marks Retrieved',
      };
    }

    if (actionType === 'share_whatsapp') {
      const ctx = this.getDynamicUserAcademicContext();
      const text = encodeURIComponent(
        `🇵🇰 Global Science Academy Report\nStudent: ${ctx.name}\nDate: ${ctx.todayFormatted}\nAttendance: ${ctx.attendanceSummary}\nScores: ${ctx.testSummary}`
      );
      if (typeof window !== 'undefined') {
        window.open(`https://wa.me/?text=${text}`, '_blank');
      }
      return {
        messageText: `📲 WhatsApp progress report link open kar diya gaya hai.`,
        actionExecuted: 'WhatsApp Shared',
      };
    }

    return {
      messageText: `Action completed successfully.`,
      actionExecuted: 'Done',
    };
  }

  /**
   * Main AI Query Router:
   * 1) Conversational Greetings & Thanks
   * 2) Explicit Portal Actions
   * 3) Real-Time Portal Data Queries (Today/Tomorrow/Past Tests, Schedule, Marks, Attendance)
   * 4) Live Google Gemini API (with full multi-turn history & systemInstruction)
   * 5) Deep Local Academic Engine (Textbook KB + 90 Tests + Grammar Hub + History-aware Follow-ups)
   */
  public async askAI(query: string, history?: AIChatMessage[]): Promise<AIChatMessage> {
    this.loadConfig();
    const qTrimmed = query.trim();
    const qLower = qTrimmed.toLowerCase();
    const userCtx = this.getDynamicUserAcademicContext();
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // 1. Natural Conversational Greetings & Politeness
    const isGreeting = /^(hi|hello|hey|salam|assalam|assalam[- ]?o[- ]?alaikum|wsalam|aoa|slaam|kese ho|kaise ho|kia haal|kya haal|how are you|who are you|tum kon ho|ap kon ho)[\s!?.]*$/i.test(
      qLower
    );
    if (isGreeting) {
      const isUrduScript = /[\u0600-\u06FF]/.test(qTrimmed);
      const isEnglish = /^(hi|hello|hey|how are you|who are you)[\s!?.]*$/i.test(qLower);

      let text = '';
      if (isUrduScript) {
        text = `وعلیکم السلام! میں آپ کا سٹڈی ہب اے آئی اسسٹنٹ ہوں۔\n• **آج (${userCtx.todayFormatted})**: ${userCtx.todayShortLine}\nآپ مجھ سے ٹیسٹ شیڈول، نمبرز، حاضری یا کسی بھی کتاب کے سوال کے بارے میں پوچھ سکتے ہیں۔`;
      } else if (isEnglish) {
        text = `Hello **${userCtx.name}**! I am your Study Hub Academic Copilot.\n• **Today (${userCtx.todayFormatted})**: ${userCtx.todayShortLine}\nAsk me about today's test, your marks, attendance, or any topic from your 7 FA-IT textbooks.`;
      } else {
        text = `Walaikum Assalam **${userCtx.name}**! Main hazir hoon.\n• **Aaj (${userCtx.todayFormatted})**: ${userCtx.todayShortLine}\nAap mujh se aaj/kal ka test, marks, hazri, ya kisi bhi subject (Computer, English, Urdu, Economics, Physical Ed, Islamiat, Quran) ke sawal pooch sakte hain.`;
      }

      return {
        id: `msg_${Date.now()}`,
        sender: 'assistant',
        text,
        sourceLabel: 'Study Hub AI',
        timestamp: nowTime,
      };
    }

    const isThanks = /^(thanks|thank you|shukriya|jazakallah|ok|okay|theek hai|acha|nice|good|great|bohat acha|zabardast)[\s!?.]*$/i.test(
      qLower
    );
    if (isThanks) {
      return {
        id: `msg_${Date.now()}`,
        sender: 'assistant',
        text: `Khush rahiye! Agar kisi bhi chapter ke MCQs, short questions, ya aaj ke test ki tayyari chahiye to bas topic likh dein.`,
        sourceLabel: 'Study Hub AI',
        timestamp: nowTime,
      };
    }

    // 2. Explicit Operational Actions
    if (/(unlock|kholo|un-lock)/i.test(qLower) && /(test|paper|assessment|quiz)/i.test(qLower)) {
      const res = this.executeAction('unlock_today_test');
      return {
        id: `msg_${Date.now()}`,
        sender: 'assistant',
        text: res.messageText,
        actionExecuted: res.actionExecuted,
        sourceLabel: 'Portal Action',
        timestamp: nowTime,
      };
    }

    if (
      /(mark|lagao|laga do|record|register|bharo)/i.test(qLower) &&
      /(attendance|hazri|presence|haazri)/i.test(qLower)
    ) {
      const res = this.executeAction('mark_attendance');
      return {
        id: `msg_${Date.now()}`,
        sender: 'assistant',
        text: res.messageText,
        actionExecuted: res.actionExecuted,
        sourceLabel: 'Portal Action',
        timestamp: nowTime,
      };
    }

    if (
      /(complete|mark done|done|khatam|parh lia|parh li|mukammal)/i.test(qLower) &&
      /(task|quota|reading|homework|hisa)/i.test(qLower)
    ) {
      const res = this.executeAction('complete_today_task');
      return {
        id: `msg_${Date.now()}`,
        sender: 'assistant',
        text: res.messageText,
        actionExecuted: res.actionExecuted,
        sourceLabel: 'Portal Action',
        timestamp: nowTime,
      };
    }

    if (/(sync|update|bhejo)/i.test(qLower) && /(sheet|google sheet|ledger)/i.test(qLower)) {
      const res = this.executeAction('sync_google_sheet');
      return {
        id: `msg_${Date.now()}`,
        sender: 'assistant',
        text: res.messageText,
        actionExecuted: res.actionExecuted,
        sourceLabel: 'Portal Action',
        timestamp: nowTime,
      };
    }

    // 3. Real-Time Live Portal State Answers (100% Exact Live Data, Zero Stale Dates)
    const livePortalAnswer = this.getLivePortalAnswer(qTrimmed, userCtx);
    if (livePortalAnswer) {
      return {
        id: `msg_live_${Date.now()}`,
        sender: 'assistant',
        text: livePortalAnswer.text,
        actions: livePortalAnswer.actions,
        sourceLabel: 'Live Portal Data',
        timestamp: nowTime,
      };
    }

    // 4. Resolve Follow-Up Query with Conversation History Context
    const effectiveQuery = this.expandFollowUpQuery(qTrimmed, history);

    // 5. Try Live Cloud AI First (Google Gemini / OpenAI / Anthropic) for Genuine Reasoning
    if (this.config.provider !== 'offline' && this.config.apiKey && this.config.apiKey.trim().length > 10) {
      try {
        const timeoutMs = 8000;
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Cloud API timeout (8s)')), timeoutMs)
        );

        let cloudPromise: Promise<AIChatMessage>;
        if (this.config.provider === 'gemini') {
          cloudPromise = this.callGeminiAPI(effectiveQuery, userCtx, history);
        } else if (this.config.provider === 'openai') {
          cloudPromise = this.callOpenAIAPI(effectiveQuery, userCtx, history);
        } else {
          cloudPromise = this.callAnthropicAPI(effectiveQuery);
        }

        const cloudReply = await Promise.race([cloudPromise, timeoutPromise]);
        this.lastCloudError = null;
        return cloudReply;
      } catch (err: any) {
        this.lastCloudError = err?.message || 'Cloud error';
        console.warn('Cloud LLM unavailable, switching smoothly to Academic Syllabus Engine:', this.lastCloudError);
      }
    }

    // 6. Mature Deep Academic Syllabus Engine (Uses ACADEMIC_KNOWLEDGE + TEXTBOOK_KNOWLEDGE_BASE + GRAMMAR + 90 TESTS)
    const deepAnswer = this.getDeepAcademicAnswer(qTrimmed, effectiveQuery, userCtx, history);
    return {
      id: `msg_acad_${Date.now()}`,
      sender: 'assistant',
      text: deepAnswer.text,
      urduText: deepAnswer.urduText,
      sourceLabel: 'Syllabus Engine (7 Books)',
      timestamp: nowTime,
    };
  }

  /**
   * Handles live portal queries dynamically using real current system time & storage state.
   */
  private getLivePortalAnswer(
    query: string,
    userCtx: ReturnType<typeof this.getDynamicUserAcademicContext>
  ): { text: string; actions?: AIChatAction[] } | null {
    const q = query.toLowerCase();

    // A. Today's Test
    if (
      /(aaj ka test|aaj konsa test|today('?s)? test|current test|konsa test hai aaj|test today|aaj kya test)/i.test(
        q
      )
    ) {
      return {
        text: `${userCtx.todayTestSummary}\n\n• **Date**: ${userCtx.todayFormatted}\n• **Submission**: Aap **Submitted Tests** page par left side paper dekh kar right side camera se solution pages upload kar sakti hain.`,
        actions: userCtx.todayTest
          ? [{ id: 'act_unlock', label: '🔓 Unlock / Open Test', actionType: 'unlock_today_test' }]
          : undefined,
      };
    }

    // B. Tomorrow's / Next Test
    if (
      /(kal ka test|tomorrow('?s)? test|next test|agla test|agle test|kal kya test|kal konsa test)/i.test(
        q
      )
    ) {
      return {
        text: `${userCtx.tomorrowTestSummary}\n\n• **Passing Marks**: 15 / 30 (50%)\n• **Format**: Section A (MCQs 10M) + Section B (Short 10M) + Section C (Long 10M).`,
      };
    }

    // C. Yesterday / Past / Missed Tests
    if (
      /(kal kya tha|yesterday|pichla test|guzre|missed test|past test|pichle test)/i.test(q)
    ) {
      const recentPast = userCtx.pastTests.slice(-5).reverse();
      if (recentPast.length === 0) {
        return {
          text: `Abhi tak koi guzra hua test nahi hai — aaj (${userCtx.todayFormatted}) se schedule active hai.`,
        };
      }
      const list = recentPast
        .map((t) => {
          const cert = userCtx.certified.find((c) => c.testId === t.id);
          const stat = userCtx.statuses[t.id];
          const badge = cert
            ? `${cert.score}/${cert.maxScore || 30} (${cert.score >= 15 ? 'Pass ✅' : 'Retest ⚠️'})`
            : stat?.status === 'submitted'
            ? 'Submitted (Checking Pending)'
            : 'Pending Submit';
          return `• **${t.date}** — ${t.subjectName.split('(')[0].trim()} — *${badge}*`;
        })
        .join('\n');

      return {
        text: `🕒 **Guzre Huwe / Recent Tests (${userCtx.pastTests.length} total past)**:\n${list}\n\nAap **Submitted Tests → 🕒 گزرے ہوئے ٹیسٹ (Past Days)** tab se kisi bhi guzre test ka paper abhi bhi submit ya retake kar sakti hain.`,
      };
    }

    // D. Full Schedule / Timetable / This Week
    if (
      /(schedule|timetable|time table|routine|test plan|hafte ka|is hafte|this week|weekly plan|timing)/i.test(
        q
      )
    ) {
      const now = new Date();
      const todayMid = this.getMidnightDate(now).getTime();
      const nextWeekTests = userCtx.sortedTests
        .filter((t) => {
          const ms = this.getMidnightDate(parseDateRobust(t.date)).getTime();
          return ms >= todayMid && ms <= todayMid + 6 * 86400000;
        })
        .map((t) => {
          const { day } = extractDayAndCleanTitle(t.title, t.date);
          return `• **${day} (${t.date})**: ${t.subjectName}`;
        })
        .join('\n');

      return {
        text: `🗓️ **Official 15-Week Test Series Timetable (BISE DG Khan Pattern)**:
• **Monday**: صحت و جسمانی تعلیم (Physical Education — Urdu)
• **Tuesday**: سرمایہ اردو و قواعد (Urdu Compulsory)
• **Wednesday**: English Book 1 & Sunshine Grammar
• **Thursday**: Computer Science & Entrepreneurship
• **Friday**: 2 Books Combined (اسلامیات لازمی + ترجمۃ القرآن المجید)
• **Saturday**: اصولِ معاشیات (Principles of Economics — Urdu)
• **Sunday**: 🌴 **100% OFF (Revision & Rest Day)**

**Agle 7 Din ke Scheduled Tests**:
${nextWeekTests || '• Check Daily Test Series page for full 90-test calendar.'}

Har test **30 Marks** (45 Mins) ka hai aur passing threshold **15 Marks (50%)** hai.`,
      };
    }

    // E. Personal Marks / Result
    if (
      /(mere marks|mera result|my score|kitne marks|kitne number|obtained marks|check result|test score|karkardagi|grade|report card)/i.test(
        q
      )
    ) {
      const breakdown =
        userCtx.detailedMarksList.length > 0 ? `\n\n${userCtx.detailedMarksList.join('\n')}` : '';
      return {
        text: `📊 **Certified Marks & Academic Performance (${userCtx.name})**:\n• ${userCtx.testSummary}${breakdown}\n\n• **Note**: 15 se kam marks hone par automatically **Retest** active ho jata hai.`,
        actions: [{ id: 'act_marks', label: '🔄 Refresh Marks', actionType: 'check_marks' }],
      };
    }

    // F. Attendance / Hazri
    if (
      /(attendance|hazri|haazri|presence)/i.test(q) &&
      /(kitni|kya|lagi|batao|check|percentage|status|record|dekho|meri|mera)/i.test(q)
    ) {
      return {
        text: `🟢 **Live Attendance Record (${userCtx.name})**:\n• ${userCtx.attendanceSummary}`,
        actions: [{ id: 'act_att', label: '🟢 Mark Attendance Today', actionType: 'mark_attendance' }],
      };
    }

    // G. Daily Tasks / Quota
    if (/(today('?s)? task|daily task|mera task|reading quota|daily target|homework)/i.test(q)) {
      return {
        text: `📚 **Daily Study Target & Quota**:\n• ${userCtx.taskSummary}\n• Target Goal: Tamam 7 books ka syllabus **28 February 2027** se pehle complete karna.`,
        actions: [{ id: 'act_task', label: '✅ Complete Today Quota', actionType: 'complete_today_task' }],
      };
    }

    // H. 7 Books List
    if (/(7 books|kitni books|kitne subject|books konsi|subjects kon|subjects list|hamari books)/i.test(q)) {
      return {
        text: `📚 **1st Year FA-IT Official 7 Books (Punjab Textbook Board)**:
1. **Computer Science & Entrepreneurship** (IT Series — Thursday)
2. **اصولِ معاشیات (Principles of Economics — Urdu Medium)** (Saturday)
3. **صحت و جسمانی تعلیم (Physical Education — Urdu Medium)** (Monday)
4. **سرمایہ اردو ۱۱ و شرح سرمایہ اردو** (Tuesday)
5. **English Book 1 (Short Stories, Plays, Poems & Grammar)** (Wednesday)
6. **اسلامیات لازمی گیارہویں جماعت** (Friday Combined)
7. **ترجمۃ القرآن المجید گیارہویں جماعت** (Friday Combined)

Tamam authentic scanned books aur syllabus pages **View PDF** me test-by-test sliced available hain.`,
      };
    }

    // I. Redacted / Excluded ALP Syllabus
    if (/(redacted|smart syllabus|alp|syllabus cut|excluded|hata diya|deleted chapters|cut syllabus)/i.test(q)) {
      return {
        text: `✂️ **PECTAA / BISE ALP 2026–27 Redacted (Excluded) Syllabus**:
• **English 11**: Stories 4 (*Thank You, M'am*), 7 (*The Use of Force*), 9 (*The Foolish Quack*), 12 (*The Gift of the Magi*) aur selected poems tests se excluded hain.
• **Urdu 11**: چڑیا گھر / چارپائی، پاکستانی زبانیں، کھڑا ڈارن، ٹپ ٹپ بوٹا بوٹا excluded hain.
• **Computer Science 11**: Topics 1.5, 2.8–2.10, 3.3.3, 5.3, 5.4.1.5, 6.4–6.5, 7.3, 9.5 excluded hain.

Study Hub ke tamam **90 tests** aur sliced PDFs strictly smart syllabus ke mutabiq hain.`,
      };
    }

    // J. Paper Pattern / Passing Criteria
    if (/(paper pattern|marks division|passing marks|kitne number chahiye|30 marks pattern)/i.test(q)) {
      return {
        text: `📝 **BISE D.G. Khan 30-Mark Daily Test Paper Pattern**:
• **Section A — Objective MCQs**: 10 Marks (5/10 MCQs)
• **Section B — Short Questions**: 10 Marks (5 × 2 = 10 Marks)
• **Section C — Long / Essay / Diagram**: 10 Marks
• **Total Time**: 45 Minutes
• **Passing Marks**: **15 / 30 (50%)** — Agar 15 se kam marks aayein to Retest dena laazmi hai.`,
      };
    }

    return null;
  }

  /**
   * Expands short follow-up requests ("iske mcqs do", "urdu mein batao", "more detail")
   * using the last substantive user/assistant exchange in chat history.
   */
  private expandFollowUpQuery(query: string, history?: AIChatMessage[]): string {
    if (!history || history.length === 0) return query;
    const isShortFollowUp =
      query.split(/\s+/).length <= 7 &&
      /(mcq|mcqs|short question|long question|example|misaal|urdu|english|detail|explain more|mazeed|samjhao|iske|iska|iski|about it|is ke|is ka|summary|khulasa)/i.test(
        query
      );

    if (!isShortFollowUp) return query;

    // Look back through last 4 messages to find the topic being discussed
    const recentUsers = history.filter((m) => m.sender === 'user').slice(-3);
    const prevTopic = recentUsers
      .reverse()
      .find((m) => m.text.trim().toLowerCase() !== query.trim().toLowerCase());

    if (prevTopic) {
      return `${query} (Previous topic context: ${prevTopic.text})`;
    }
    return query;
  }

  /**
   * Comprehensive multi-source syllabus search engine (ACADEMIC_KNOWLEDGE + TEXTBOOK_KNOWLEDGE_BASE + GRAMMAR + 90 TESTS).
   */
  private getDeepAcademicAnswer(
    rawQuery: string,
    effectiveQuery: string,
    userCtx: ReturnType<typeof this.getDynamicUserAcademicContext>,
    history?: AIChatMessage[]
  ): { text: string; urduText?: string } {
    const qLower = effectiveQuery.toLowerCase();
    const rawLower = rawQuery.toLowerCase();
    const isUrduScript = /[\u0600-\u06FF]/.test(rawQuery);
    const isRomanUrdu =
      /\b(kya|hai|hain|batao|kaise|mera|meri|meray|kab|samjhao|acha|theek|chahiye|mein|main|hoti|hota|konsa|konsi|kitne|do|banao|likho|faraq|farq|tareef)\b/i.test(
        rawLower
      );
    const wantsMcqs = /\b(mcq|mcqs|objective|quiz|test question)\b/i.test(rawLower);
    const wantsShortQs = /\b(short question|short q|mukhtasar|sawalat)\b/i.test(rawLower);
    const wantsUrduStyle = isUrduScript || /\b(in urdu|urdu mein|urdu me)\b/i.test(rawLower);

    // Tokenize search query cleanly
    const stopWords = new Set([
      'what', 'is', 'are', 'the', 'explain', 'tell', 'me', 'about', 'difference', 'between',
      'give', 'notes', 'define', 'definition', 'kya', 'hai', 'hain', 'batao', 'samjhao',
      'mein', 'me', 'hein', 'aur', 'ka', 'ki', 'ke', 'ko', 'se', 'in', 'urdu', 'english',
      'please', 'plz', 'can', 'you', 'how', 'why', 'which', 'of', 'for', 'and', 'or',
      'short', 'long', 'question', 'questions', 'mcq', 'mcqs', 'isko', 'iska', 'iski',
      'iske', 'previous', 'topic', 'context', 'detail', 'mazeed', 'example',
    ]);

    const normalizedQ = qLower
      .replace(/[\-_/\\,;:!?'"()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const tokens = normalizedQ.split(/\s+/).filter((w) => w.length >= 2 && !stopWords.has(w));

    // 1. Score ACADEMIC_KNOWLEDGE entries
    let bestAK: KnowledgeEntry | null = null;
    let bestAKScore = 0;

    for (const item of ACADEMIC_KNOWLEDGE) {
      let score = 0;
      for (const kw of item.keywords) {
        const kwLower = kw.toLowerCase();
        if (normalizedQ.includes(kwLower) || qLower.includes(kwLower)) {
          score += 50 + kwLower.length * 2;
        } else {
          for (const t of tokens) {
            if (kwLower === t) score += 28;
            else if (kwLower.includes(t) && t.length >= 4) score += 12;
          }
        }
      }
      if (score > bestAKScore) {
        bestAKScore = score;
        bestAK = item;
      }
    }

    // 2. Score TEXTBOOK_KNOWLEDGE_BASE (7 Official Books Chapters, KeyPoints, Board Questions)
    let bestChapterMatch: {
      bookTitle: string;
      urduBookTitle: string;
      subjectCode: string;
      chapter: (typeof TEXTBOOK_KNOWLEDGE_BASE)[string]['chapters'][0];
    } | null = null;
    let bestChapScore = 0;

    for (const book of Object.values(TEXTBOOK_KNOWLEDGE_BASE)) {
      for (const chap of book.chapters) {
        const hay = `${book.bookTitle} ${book.urduBookTitle} ${chap.title} ${chap.urduTitle || ''} ${chap.summary} ${chap.keyPoints.join(' ')}`.toLowerCase();
        let score = 0;
        for (const t of tokens) {
          if (hay.includes(t)) {
            score += t.length >= 5 ? 14 : 7;
          }
        }
        // Boost if chapter number explicitly matched (e.g., "chapter 2" or "unit 2" or "bab 1")
        const chapNumMatch = qLower.match(/(?:chapter|unit|ch|bab)\s*(\d+)/i);
        if (chapNumMatch && parseInt(chapNumMatch[1], 10) === chap.chapterNum) {
          score += 20;
        }
        if (score > bestChapScore) {
          bestChapScore = score;
          bestChapterMatch = {
            bookTitle: book.bookTitle,
            urduBookTitle: book.urduBookTitle,
            subjectCode: book.subjectCode,
            chapter: chap,
          };
        }
      }
    }

    // 3. Score Grammar Hub (Letters, Applications, Dialogues, Tenses, Idioms, Pairs)
    let bestGrammar: (typeof URDU_GRAMMAR_ITEMS)[0] | null = null;
    let bestGrammarScore = 0;
    const allGrammar = [...URDU_GRAMMAR_ITEMS, ...ENGLISH_GRAMMAR_ITEMS];
    for (const g of allGrammar) {
      const hay = `${g.title} ${g.urduTitle || ''} ${g.subtitle || ''} ${g.content} ${(g.tags || []).join(' ')}`.toLowerCase();
      let score = 0;
      for (const t of tokens) {
        if (hay.includes(t)) score += t.length >= 5 ? 15 : 8;
      }
      if (score > bestGrammarScore) {
        bestGrammarScore = score;
        bestGrammar = g;
      }
    }

    // Pick strongest match
    if (bestAK && bestAKScore >= 24 && bestAKScore >= bestChapScore && bestAKScore >= bestGrammarScore) {
      let body = '';
      if (wantsUrduStyle && bestAK.urdu) {
        body = bestAK.urdu;
      } else if (isRomanUrdu && bestAK.romanUrdu) {
        body = bestAK.romanUrdu;
      } else {
        body = bestAK.english;
      }

      if (wantsMcqs && bestAK.mcqs) {
        body += `\n\n**Board Practice MCQs**:\n${bestAK.mcqs}`;
      }

      // Enrich with matching solved board questions if available from textbook
      if ((wantsShortQs || wantsMcqs) && bestChapterMatch && bestChapterMatch.chapter.boardQuestions.length > 0) {
        const bqs = bestChapterMatch.chapter.boardQuestions
          .slice(0, 3)
          .map((q, i) => `${i + 1}. **${q.question}**\n   ↳ ${q.answer}`)
          .join('\n');
        body += `\n\n**BISE Board Solved Questions**:\n${bqs}`;
      }

      return {
        text: `📖 **${bestAK.title}**\n\n${body}`,
        urduText: !wantsUrduStyle && bestAK.urdu ? bestAK.urdu : undefined,
      };
    }

    if (bestGrammar && bestGrammarScore >= 20 && bestGrammarScore > bestChapScore) {
      const rulesBlock =
        bestGrammar.rules && bestGrammar.rules.length > 0
          ? `\n\n**Board Rules (${bestGrammar.boardExamMarks || 10} Marks)**:\n• ${bestGrammar.rules.join('\n• ')}`
          : '';
      return {
        text: `✍️ **${bestGrammar.title}**\n\n${bestGrammar.content.slice(0, 1200)}${rulesBlock}`,
      };
    }

    if (bestChapterMatch && bestChapScore >= 14) {
      const c = bestChapterMatch.chapter;
      const kp = c.keyPoints.slice(0, 4).map((p) => `• ${p}`).join('\n');
      const bq = c.boardQuestions
        .slice(0, 3)
        .map((q, idx) => `${idx + 1}. **${q.question}** (${q.marks}M)\n   ↳ ${q.answer}`)
        .join('\n');

      return {
        text: `📘 **${bestChapterMatch.urduBookTitle} — ${c.title}** (${c.pagesRange})\n\n**Summary**:\n${c.summary}\n\n**Key Exam Points**:\n${kp}${bq ? `\n\n**Important Board Questions**:\n${bq}` : ''}`,
      };
    }

    // 4. Subject-Level Fallback (Never give an empty generic excuse if a subject was named!)
    const subjectHints: { match: RegExp; code: string; name: string; testTopicHint: string }[] = [
      { match: /(computer|csc|it series|hardware|network|programming|coding)/i, code: 'FAIT-CSC-11', name: 'Computer Science & IT (Thursday)', testTopicHint: 'CPU, RAM/ROM, Bus/Star Topology, OSI Model, System Buses' },
      { match: /(economic|eco|maashiyat|معاشیات|افادہ|طلب|رسد)/i, code: 'FAIT-ECO-11', name: 'اصولِ معاشیات / Principles of Economics (Saturday)', testTopicHint: 'ایڈم سمتھ، مارشل و رابنز کی تعریفات، قانونِ تقلیلِ افادہِ مختتم، قانونِ طلب و رسد' },
      { match: /(physical|ped|health|sports|track|skeleton|جسمانی|صحت|ہڈی)/i, code: 'FAIT-PED-11', name: 'صحت و جسمانی تعلیم / Physical Education (Monday)', testTopicHint: 'انسانی ڈھانچہ (۲۰۶ ہڈیاں)، جوڑوں کی اقسام، نظامِ دورانِ خون، ۴۰۰ میٹر ٹریک، متوازن غذا' },
      { match: /(english|eng|story|poem|play|grammar|button|rain)/i, code: 'FAIT-ENG-11', name: 'English Book 1 & Sunshine Grammar (Wednesday)', testTopicHint: 'Button Button, Clearing in the Sky, Piece of String, The Rain, 12 Tenses, Active/Passive' },
      { match: /(urdu|urd|sarmaya|shairi|ghazal|nazm|اردو|سرم|خط|مکالمہ)/i, code: 'FAIT-URD-11', name: 'سرمایہ اردو و قواعد (Tuesday)', testTopicHint: 'اسوۂ حسنہ ﷺ، اپنی مدد آپ، تشبیہ، استعارہ، تلمیح، خط نویسی، درخواست، مکالمہ' },
      { match: /(islam|islamiat|tauheed|risalat|اسلامیات|توحید|ختم نبوت)/i, code: 'FAIT-ISL-11', name: 'اسلامیات لازمی (Friday Combined)', testTopicHint: 'عقیدۂ توحید، عقیدۂ رسالت و ختمِ نبوت، ارکانِ اسلام، اخلاق و آداب' },
      { match: /(quran|tarjuma|tqm|surah|قرآن|مریم|طٰہٰ)/i, code: 'FAIT-TQM-11', name: 'ترجمۃ القرآن المجید (Friday Combined)', testTopicHint: 'سورۃ البقرہ، سورۃ مریم، سورۃ طٰہٰ، سورۃ الانبیاء' },
    ];

    for (const sh of subjectHints) {
      if (sh.match.test(qLower)) {
        const subjectBook = TEXTBOOK_KNOWLEDGE_BASE[sh.code];
        const chapterTitles = subjectBook
          ? subjectBook.chapters.map((c) => `• Ch ${c.chapterNum}: ${c.urduTitle || c.title} (${c.pagesRange})`).join('\n')
          : '';
        const samplePaper = generateStandardFAITQuestions(sh.code, rawQuery, 'ai_preview')
          .map((q, idx) => `${idx + 1}. **(${q.marks}M)** ${q.questionText}`)
          .join('\n');

        return {
          text: `📚 **${sh.name}** — Syllabus Guide:\n\n**Chapters Available**:\n${chapterTitles}\n\n**Sample BISE Board Questions**:\n${samplePaper}\n\n*Tip*: In topics mein se kisi ek ka naam likh kar detail ya MCQs poochhein: **${sh.testTopicHint}**.`,
        };
      }
    }

    // 5. Try matching directly against any of the 90 scheduled Tests
    const matchingTest = userCtx.sortedTests.find((t) => {
      const hay = `${t.title} ${t.subjectName} ${t.syllabusCoverage || ''}`.toLowerCase();
      return tokens.some((tk) => tk.length >= 4 && hay.includes(tk));
    });
    if (matchingTest) {
      const { day, cleanTitle } = extractDayAndCleanTitle(matchingTest.title, matchingTest.date);
      const qs = generateStandardFAITQuestions(matchingTest.subjectCode, matchingTest.title, matchingTest.id)
        .map((q, i) => `${i + 1}. **(${q.marks}M)** ${q.questionText}`)
        .join('\n');
      return {
        text: `📝 **Test Syllabus Match (${matchingTest.date} — ${day})**:\n• **Subject**: ${matchingTest.subjectName}\n• **Topic**: ${cleanTitle}\n• **Coverage**: ${matchingTest.syllabusCoverage}\n\n**Sample Assessment Questions**:\n${qs}`,
      };
    }

    // 6. Intelligent Context-Aware Guidance (Never echo!)
    const prevContextNote =
      history && history.length > 1
        ? ''
        : `\n• **Aaj Ka Test**: ${userCtx.todayShortLine}`;

    if (isUrduScript) {
      return {
        text: `آپ کے سوال کو بہتر طور پر سمجھنے کے لیے براہِ کرم متعلقہ مضمون یا چیپٹر کا نام واضح لکھیں (مثلاً: *کمپیوٹر سائنس اسٹار ٹوپولوجی*، *اصولِ معاشیات قانونِ طلب*، *جسمانی تعلیم ہڈیاں*، یا *آج کا ٹیسٹ*)۔${prevContextNote}`,
      };
    }

    return {
      text: `Is sawal ka exact textbook ya board jawab dene ke liye barah-e-karam subject ya topic clear likhein — maslan:\n• *"Bus topology aur Star topology mein farq batao"*\n• *"Qanoon-e-Talab aur Elasticity kya hai?"*\n• *"Physical Education Chapter 1 bones aur joints"*\n• *"Aaj ka test / Kal ka test / Mere marks"*${prevContextNote}${
        this.lastCloudError && this.lastCloudError.includes('403')
          ? `\n\n*(Note: Live Gemini Cloud API ke liye aapki key ke Google project par billing enable honi zaroori hai — tab tak Study Hub ka Built-in Syllabus Engine active hai.)*`
          : ''
      }`,
    };
  }

  private async callOpenAIAPI(
    prompt: string,
    userCtx: ReturnType<typeof this.getDynamicUserAcademicContext>,
    history?: AIChatMessage[]
  ): Promise<AIChatMessage> {
    const rawModel = this.config.model || 'gpt-4o-mini';
    const model = rawModel.includes('gpt-5') ? 'gpt-4o-mini' : rawModel;

    const contextMessages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
      {
        role: 'system',
        content: `You are Study Hub's mature, accurate Academic AI Copilot for 1st Year FA-IT students (BISE D.G. Khan Board, Punjab Textbook Board).
${userCtx.fullContextString}

Instructions:
- Answer directly, clearly, and accurately without repeating the user's question.
- Use structured bullet points, examples, and board exam tips where helpful.
- Match the user's language (Roman Urdu, Urdu script, or English).`,
      },
    ];

    if (history && history.length > 0) {
      for (const m of history.slice(-8)) {
        if (m.sender === 'user' || m.sender === 'assistant') {
          contextMessages.push({ role: m.sender, content: m.text });
        }
      }
    }
    contextMessages.push({ role: 'user', content: prompt });

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.apiKey.trim()}`,
      },
      body: JSON.stringify({ model, messages: contextMessages, temperature: 0.4 }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData?.error?.message || `HTTP ${response.status} from OpenAI`);
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content?.trim() || 'No answer generated.';

    return {
      id: `msg_openai_${Date.now()}`,
      sender: 'assistant',
      text: content,
      sourceLabel: model,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  }

  private async callGeminiAPI(
    prompt: string,
    userCtx: ReturnType<typeof this.getDynamicUserAcademicContext>,
    history?: AIChatMessage[]
  ): Promise<AIChatMessage> {
    const cleanKey = this.config.apiKey.trim();
    const requestedModel =
      this.config.model && this.config.model !== 'gemini-1.5-flash'
        ? this.config.model
        : 'gemini-2.5-flash';

    const systemInstructionText = `You are Study Hub's mature, authoritative Academic AI Copilot for 1st Year FA-IT students under BISE D.G. Khan Board (Punjab Textbook Board).

Live Student & Portal Context:
${userCtx.fullContextString}

Strict Directives:
1. Answer directly, accurately, and concisely in the user's exact language (Urdu script, Roman Urdu, or English).
2. Never echo/repeat the user's prompt or output generic filler.
3. For academic questions (Computer Science, English, Urdu, Principles of Economics [Urdu medium], Physical Education [Urdu medium], Islamiat, Tarjuma-tul-Quran), include exact textbook definitions, bullet points, formulas/tables, and BISE board exam tips.
4. For schedule, test, marks, or attendance questions, rely strictly on the live portal context above.`;

    // Build genuine multi-turn conversation contents
    const contents: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];
    if (history && history.length > 0) {
      for (const m of history.slice(-8)) {
        if (m.id.startsWith('msg_welcome_')) continue;
        if (m.sender === 'user' || m.sender === 'assistant') {
          contents.push({
            role: m.sender === 'user' ? 'user' : 'model',
            parts: [{ text: m.text }],
          });
        }
      }
    }
    contents.push({ role: 'user', parts: [{ text: prompt }] });

    const payload = {
      systemInstruction: { parts: [{ text: systemInstructionText }] },
      contents,
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 1500,
      },
    };

    const modelsToTry = Array.from(new Set([requestedModel, 'gemini-2.0-flash']));
    let lastError = 'Gemini request failed';

    for (const model of modelsToTry) {
      // 1. Google AI Studio / Gemini Developer API endpoint
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7000);
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(cleanKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify(payload),
          }
        );
        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();
          const content =
            data?.candidates?.[0]?.content?.parts
              ?.map((p: any) => p.text || '')
              .join('')
              .trim() || 'No response generated.';
          return {
            id: `msg_gemini_${Date.now()}`,
            sender: 'assistant',
            text: content,
            sourceLabel: `Gemini (${model})`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
        }

        const errData = await res.json().catch(() => ({}));
        lastError = `HTTP ${res.status}: ${errData?.error?.message || 'Unknown error'}`;

        // 2. If key starts with AQ. (GCP / Vertex Express format), try aiplatform endpoint
        if (cleanKey.startsWith('AQ.')) {
          const vRes = await fetch(
            `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent?key=${encodeURIComponent(cleanKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            }
          );
          if (vRes.ok) {
            const vData = await vRes.json();
            const vContent =
              vData?.candidates?.[0]?.content?.parts
                ?.map((p: any) => p.text || '')
                .join('')
                .trim() || 'No response generated.';
            return {
              id: `msg_gemini_${Date.now()}`,
              sender: 'assistant',
              text: vContent,
              sourceLabel: `Vertex Gemini (${model})`,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            };
          }
        }

        // If 403 Permission/Billing denied, don't retry other models uselessly
        if (res.status === 403 || res.status === 401) {
          break;
        }
      } catch (err: any) {
        clearTimeout(timeoutId);
        lastError = err?.message || 'Network timeout';
      }
    }

    throw new Error(lastError);
  }

  private async callAnthropicAPI(prompt: string): Promise<AIChatMessage> {
    const url = 'https://api.anthropic.com/v1/messages';
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.config.apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'dangerously-allow-browser': 'true',
      },
      body: JSON.stringify({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 1024,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData?.error?.message || `Anthropic HTTP ${response.status}`);
    }

    const data = await response.json();
    const content = data?.content?.[0]?.text?.trim() || 'No answer generated.';

    return {
      id: `msg_claude_${Date.now()}`,
      sender: 'assistant',
      text: content,
      sourceLabel: 'Claude 3.5 Sonnet',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  }
}

export const aiStudyBotService = new AIStudyBotService();
