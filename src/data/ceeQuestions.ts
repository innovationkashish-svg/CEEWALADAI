// CEE practice questions (answered sets from the original medical-prep data).
export interface CeeQuestion {
  id: string;
  q: string;
  options: string[];
  answer: number;
  explanation: string;
  subject: string;
  chapter: string;
  paper: string | null;
}

export const ceeQuestions: CeeQuestion[] = [
  {
    "id": "CEE-2024-PHY-001",
    "q": "The dimensional formula of Planck's constant (h) is equivalent to that of:",
    "options": [
      "Linear momentum",
      "Angular momentum",
      "Work / Energy",
      "Power"
    ],
    "answer": 1,
    "explanation": "Energy E = hν => [h] = [E] / [ν] = [M L² T⁻²] / [T⁻¹] = [M L² T⁻¹]. Angular momentum L = mvr => [L] = [M] [L T⁻¹] [L] = [M L² T⁻¹]. Thus, Planck's constant shares the exact dimensions of angular momentum (action).",
    "subject": "Physics",
    "chapter": "Units and Measurements",
    "paper": "CEE Model Practice Paper 2024"
  },
  {
    "id": "CEE-2024-CHM-002",
    "q": "Which of the following molecules has a linear geometry according to VSEPR theory?",
    "options": [
      "SO₂",
      "BeCl₂",
      "H₂O",
      "SnCl₂"
    ],
    "answer": 1,
    "explanation": "In BeCl₂, beryllium is sp hybridized with two bonding pairs and zero lone pairs, forming a 180° bond angle (linear shape). In contrast, SO₂, H₂O, and SnCl₂ all possess lone pairs on the central atom and adopt bent / angular geometries.",
    "subject": "Chemistry",
    "chapter": "Chemical Bonding",
    "paper": "CEE Model Practice Paper 2024"
  },
  {
    "id": "CEE-2024-BIO-003",
    "q": "Which cell organelle is known as the 'suicide bag' of the cell due to its rich content of acid hydrolases?",
    "options": [
      "Ribosome",
      "Peroxisome",
      "Lysosome",
      "Golgi apparatus"
    ],
    "answer": 2,
    "explanation": "Lysosomes contain hydrolytic enzymes (such as lipases, proteases, and carbohydrases) active at acidic pH (~5.0). If the membrane ruptures under damaged cellular conditions, they digest cell constituents, earning the moniker 'suicide bags'.",
    "subject": "Biology",
    "chapter": "Cell Biology",
    "paper": "CEE Model Practice Paper 2024"
  },
  {
    "id": "CEE-2025-PHY-001",
    "q": "A step-up transformer converts 220 V into 2200 V. If the primary coil has 600 turns, how many turns are in the secondary coil?",
    "options": [
      "60 turns",
      "6000 turns",
      "1200 turns",
      "3000 turns"
    ],
    "answer": 1,
    "explanation": "According to the transformer turns ratio: Vs / Vp = Ns / Np. Therefore, Ns = Np × (Vs / Vp) = 600 × (2200 / 220) = 600 × 10 = 6000 turns.",
    "subject": "Physics",
    "chapter": "Electromagnetic Induction",
    "paper": "CEE Model Practice Paper 2025"
  },
  {
    "id": "CEE-2025-CHM-002",
    "q": "Which of the following amino acids contains a sulfur atom in its side chain?",
    "options": [
      "Alanine",
      "Methionine",
      "Lysine",
      "Glycine"
    ],
    "answer": 1,
    "explanation": "Methionine and Cysteine are the two sulfur-containing proteinogenic amino acids. Methionine has a nonpolar thioether side chain (-CH2-CH2-S-CH3), whereas Cysteine has a thiol (-SH) group.",
    "subject": "Chemistry",
    "chapter": "Biomolecules",
    "paper": "CEE Model Practice Paper 2025"
  },
  {
    "id": "CEE-2025-BIO-003",
    "q": "The pacemaker of the human heart, responsible for initiating normal sinus rhythm, is the:",
    "options": [
      "Atrioventricular (AV) Node",
      "Bundle of His",
      "Sinoatrial (SA) Node",
      "Purkinje Fibres"
    ],
    "answer": 2,
    "explanation": "The Sinoatrial (SA) node, situated in the upper right wall of the right atrium, generates spontaneous action potentials at the highest intrinsic rate (70-80 impulses/min) and acts as the primary pacemaker of the mammalian heart.",
    "subject": "Biology",
    "chapter": "Human Circulatory System",
    "paper": "CEE Model Practice Paper 2025"
  },
  {
    "id": "CEE-2025-MAT-004",
    "q": "If 15 doctors can examine 150 patients in 5 hours, how many doctors are needed to examine 300 patients in 2.5 hours?",
    "options": [
      "30",
      "45",
      "60",
      "75"
    ],
    "answer": 2,
    "explanation": "Using work formula: (M1 × T1) / W1 = (M2 × T2) / W2. Here (15 × 5) / 150 = (M2 × 2.5) / 300. 75 / 150 = 0.5. So (M2 × 2.5) / 300 = 0.5 => M2 × 2.5 = 150 => M2 = 150 / 2.5 = 60 doctors.",
    "subject": "MAT",
    "chapter": "Aptitude and Proportions",
    "paper": "CEE Model Practice Paper 2025"
  },
  {
    "id": "CEE-BIO-BOT-001",
    "q": "The primary CO₂ acceptor in C₄ plants during photosynthetic carbon fixation is:",
    "options": [
      "Ribulose-1,5-bisphosphate (RuBP)",
      "Phosphoenolpyruvate (PEP)",
      "Oxaloacetic acid (OAA)",
      "3-Phosphoglyceric acid (PGA)"
    ],
    "answer": 1,
    "explanation": "In C₄ plants, the primary carbon dioxide acceptor in mesophyll cells is the 3-carbon molecule Phosphoenolpyruvate (PEP), catalyzed by PEP carboxylase. The first stable product formed is oxaloacetic acid (OAA), a 4-carbon organic acid.",
    "subject": "Biology",
    "chapter": "Photosynthesis",
    "paper": null
  },
  {
    "id": "CEE-BIO-BOT-002",
    "q": "Double fertilization is a characteristic feature unique to:",
    "options": [
      "Gymnosperms",
      "Angiosperms",
      "Pteridophytes",
      "Bryophytes"
    ],
    "answer": 1,
    "explanation": "Double fertilization, discovered by S.G. Nawaschin, involves two fertilization events in the angiosperm embryo sac: syngamy (fusion of egg and male gamete to form a diploid zygote) and triple fusion (fusion of second male gamete with diploid secondary nucleus to form triploid primary endosperm nucleus).",
    "subject": "Biology",
    "chapter": "Plant Reproduction",
    "paper": null
  },
  {
    "id": "CEE-BIO-BOT-003",
    "q": "During which phase of meiosis does crossing over between homologous non-sister chromatids take place?",
    "options": [
      "Leptotene",
      "Zygotene",
      "Pachytene",
      "Diplotene"
    ],
    "answer": 2,
    "explanation": "Crossing over (recombination of genetic material mediated by the enzyme recombinase) occurs during the Pachytene stage of Prophase I in meiosis. Homologous chromosomes have synapsed during Zygotene to form bivalents/tetrads.",
    "subject": "Biology",
    "chapter": "Cell Division",
    "paper": null
  },
  {
    "id": "CEE-BIO-ZOO-001",
    "q": "Which hormone is responsible for triggering ovulation from the mature Graafian follicle in the human female menstrual cycle?",
    "options": [
      "Progesterone",
      "Follicle Stimulating Hormone (FSH)",
      "Luteinizing Hormone (LH)",
      "Human Chorionic Gonadotropin (hCG)"
    ],
    "answer": 2,
    "explanation": "A rapid surge in Luteinizing Hormone (LH surge) mid-cycle (around day 14) induces the final maturation and rupture of the Graafian follicle, releasing the secondary oocyte into the peritoneal cavity (ovulation).",
    "subject": "Biology",
    "chapter": "Human Reproduction",
    "paper": null
  },
  {
    "id": "CEE-BIO-ZOO-002",
    "q": "The functional filtration unit of the mammalian kidney is the nephron. Ultrafiltration primarily occurs in:",
    "options": [
      "Loop of Henle",
      "Glomerulus and Bowman's capsule",
      "Proximal Convoluted Tubule (PCT)",
      "Collecting Duct"
    ],
    "answer": 1,
    "explanation": "Ultrafiltration occurs across the filtration membrane composed of glomerular capillary endothelium, basement membrane, and the podocyte slit diaphragms of Bowman's capsule under high net hydrostatic pressure (~10-15 mmHg).",
    "subject": "Biology",
    "chapter": "Excretion",
    "paper": null
  },
  {
    "id": "CEE-BIO-ZOO-003",
    "q": "In which phylum is the presence of a water vascular system (ambulacral system) an exclusive diagnostic hallmark?",
    "options": [
      "Arthropoda",
      "Echinodermata",
      "Mollusca",
      "Annelida"
    ],
    "answer": 1,
    "explanation": "The water vascular (ambulacral) system is a modified coelomic hydraulic canal network present uniquely in Echinoderms (such as Asterias / starfish). It functions in locomotion, food capture, gas exchange, and sensory reception via tube feet.",
    "subject": "Biology",
    "chapter": "Animal Kingdom",
    "paper": null
  },
  {
    "id": "CEE-CHM-ORG-001",
    "q": "Which of the following compounds gives a positive Iodoform test upon warming with I₂ and aqueous NaOH?",
    "options": [
      "Methanol",
      "Ethanol",
      "1-Propanol",
      "Benzaldehyde"
    ],
    "answer": 1,
    "explanation": "The iodoform test is given by compounds having a methyl ketone group (CH3-C=O) or secondary alcohols with a CH3-CH(OH)- group that can be oxidised to methyl ketones. Ethanol (CH3-CH2-OH) has this group and oxidises to acetaldehyde (CH3-CHO), giving a yellow precipitate of CHI3.",
    "subject": "Chemistry",
    "chapter": "Carbonyl Compounds",
    "paper": null
  },
  {
    "id": "CEE-CHM-ORG-002",
    "q": "Phenol reacts with chloroform in the presence of aqueous NaOH at 340 K to form salicylaldehyde. This reaction is known as:",
    "options": [
      "Kolbe's electrolytic reaction",
      "Reimer-Tiemann reaction",
      "Friedel-Crafts acylation",
      "Cannizzaro reaction"
    ],
    "answer": 1,
    "explanation": "The treatment of phenol with chloroform (CHCl3) in the presence of sodium hydroxide introduces an aldehyde group (-CHO) predominantly at the ortho-position, forming salicylaldehyde. This is the classic Reimer-Tiemann reaction involving dichlorocarbene (:CCl2) as the reactive intermediate.",
    "subject": "Chemistry",
    "chapter": "Alcohols, Phenols and Ethers",
    "paper": null
  },
  {
    "id": "CEE-CHM-ORG-003",
    "q": "Which among the following carbocations is the most stable due to resonance and hyperconjugation?",
    "options": [
      "Methyl carbocation (CH3⁺)",
      "Ethyl carbocation (CH3-CH2⁺)",
      "Isopropyl carbocation ((CH3)2CH⁺)",
      "Tert-butyl carbocation ((CH3)3C⁺)"
    ],
    "answer": 3,
    "explanation": "Tert-butyl carbocation ((CH3)3C⁺) possesses 9 alpha-hydrogens, leading to extensive hyperconjugative stabilization (+I inductive effect from three methyl groups). Its stability follows the order: 3° > 2° > 1° > methyl.",
    "subject": "Chemistry",
    "chapter": "General Organic Chemistry",
    "paper": null
  },
  {
    "id": "CEE-CHM-PHY-001",
    "q": "What is the pH of a 10⁻⁸ M aqueous solution of HCl at 25 °C?",
    "options": [
      "8",
      "6.98",
      "7.00",
      "1.00"
    ],
    "answer": 1,
    "explanation": "Because HCl is extremely dilute, we cannot neglect the [H⁺] contributed by the auto-ionization of water (10⁻⁷ M). Total [H⁺] = [H⁺]_(HCl) + [H⁺]_(water) ≈ 10⁻⁸ + 10⁻⁷ = 1.1 × 10⁻⁷ M. Therefore, pH = -log(1.1 × 10⁻⁷) ≈ 6.98. An acidic solution can never have a pH > 7 at 25 °C.",
    "subject": "Chemistry",
    "chapter": "Ionic Equilibrium",
    "paper": null
  },
  {
    "id": "CEE-CHM-INORG-001",
    "q": "Which of the following transition metal complexes exhibits diamagnetic behavior?",
    "options": [
      "[Fe(CN)₆]³⁻",
      "[Fe(CN)₆]⁴⁻",
      "[FeF₆]³⁻",
      "[Cr(H₂O)₆]³⁺"
    ],
    "answer": 1,
    "explanation": "In [Fe(CN)₆]⁴⁻, iron is in the +2 oxidation state (3d⁶). Cyanide (CN⁻) is a strong field ligand that forces all 6 d-electrons to pair up in the lower t2g orbitals: (t2g)⁶(eg)⁰. With zero unpaired electrons (n = 0), the complex is completely diamagnetic.",
    "subject": "Chemistry",
    "chapter": "Coordination Compounds",
    "paper": null
  },
  {
    "id": "CEE-MAT-001",
    "q": "Find the missing number in the following sequence: 2, 6, 12, 20, 30, ?",
    "options": [
      "40",
      "42",
      "44",
      "48"
    ],
    "answer": 1,
    "explanation": "Look at the differences between successive terms: 6 - 2 = 4, 12 - 6 = 6, 20 - 12 = 8, 30 - 20 = 10. The difference increases by +2 each step. Next difference must be 12. Therefore, 30 + 12 = 42. Alternatively, pattern is n(n+1): 1×2=2, 2×3=6, 3×4=12, 4×5=20, 5×6=30, 6×7=42.",
    "subject": "MAT",
    "chapter": "Number Series",
    "paper": null
  },
  {
    "id": "CEE-MAT-002",
    "q": "Pointing to a photograph, a woman says: 'He is the only son of the father of my brother.' How is the man in the photograph related to the woman?",
    "options": [
      "Father",
      "Uncle",
      "Brother",
      "Nephew"
    ],
    "answer": 2,
    "explanation": "'Father of my brother' = woman's father. 'Only son of my father' = the woman's brother (since he is the only male child of that father). Hence, the man in the photo is her brother.",
    "subject": "MAT",
    "chapter": "Blood Relations",
    "paper": null
  },
  {
    "id": "CEE-MAT-003",
    "q": "If DOCTOR is coded as FQEVSU in a certain code language, how will PATIENT be written in that code?",
    "options": [
      "RCVKGPV",
      "QBUJFO",
      "RBVKHPV",
      "RCWJGPV"
    ],
    "answer": 0,
    "explanation": "Each letter is shifted forward by +2 positions in the alphabetical order: D(+2)->F, O(+2)->Q, C(+2)->E, T(+2)->V, O(+2)->Q, R(+2)->T (pattern +2 for each char). Applying +2 to PATIENT: P->R, A->C, T->V, I->K, E->G, N->P, T->V => RCVKGPV.",
    "subject": "MAT",
    "chapter": "Coding-Decoding",
    "paper": null
  },
  {
    "id": "CEE-PHY-OPT-001",
    "q": "An ideal gas undergoes an adiabatic expansion. Which of the following quantities remains constant throughout the process?",
    "options": [
      "Temperature",
      "Heat content (dQ = 0)",
      "Pressure",
      "Internal energy"
    ],
    "answer": 1,
    "explanation": "In an adiabatic process, there is no heat exchange between the thermodynamic system and its surroundings (dQ = 0). According to the first law of thermodynamics (dQ = dU + dW), 0 = dU + dW, meaning work is done entirely at the expense of internal energy.",
    "subject": "Physics",
    "chapter": "Thermodynamics",
    "paper": null
  },
  {
    "id": "CEE-PHY-OPT-002",
    "q": "A ray of light enters a glass prism of refractive index √3 at an angle of incidence 60°. What is the critical angle for glass-air interface?",
    "options": [
      "sin⁻¹(1/√3)",
      "45°",
      "30°",
      "60°"
    ],
    "answer": 0,
    "explanation": "Critical angle C is given by the relation sin C = 1 / μ. For refractive index μ = √3, sin C = 1 / √3, hence C = sin⁻¹(1/√3) ≈ 35.26°.",
    "subject": "Physics",
    "chapter": "Ray Optics",
    "paper": null
  },
  {
    "id": "CEE-PHY-OPT-003",
    "q": "When a convex lens of focal length f is dipped into water (μ = 4/3), its focal length:",
    "options": [
      "Increases by about 4 times",
      "Decreases by about 4 times",
      "Remains unchanged",
      "Becomes negative (diverging)"
    ],
    "answer": 0,
    "explanation": "According to the Lens Maker's Formula: 1/f = (μ_rel - 1)(1/R1 - 1/R2). In air (glass μ=1.5), (1.5 - 1) = 0.5. In water, (1.5 / 1.333 - 1) = (9/8 - 1) = 1/8 = 0.125. Therefore, f_water / f_air = 0.5 / 0.125 = 4. The focal length increases approximately 4-fold.",
    "subject": "Physics",
    "chapter": "Ray Optics",
    "paper": null
  },
  {
    "id": "CEE-PHY-MEC-001",
    "q": "A body of mass 5 kg is thrown vertically upwards with a speed of 20 m/s. What is its kinetic energy at the highest point? (g = 10 m/s²)",
    "options": [
      "1000 J",
      "500 J",
      "0 J",
      "250 J"
    ],
    "answer": 2,
    "explanation": "At the highest point of a vertically projected body, its instantaneous velocity is zero. Since kinetic energy KE = (1/2)mv², when v = 0, KE = 0 J. All the initial kinetic energy is converted into gravitational potential energy.",
    "subject": "Physics",
    "chapter": "Work, Energy and Power",
    "paper": null
  },
  {
    "id": "CEE-PHY-MEC-002",
    "q": "If the momentum of a body increases by 20%, what is the percentage increase in its kinetic energy?",
    "options": [
      "20%",
      "40%",
      "44%",
      "48%"
    ],
    "answer": 2,
    "explanation": "Kinetic energy K is related to linear momentum P by K = P² / (2m). If momentum increases by 20%, new momentum P' = 1.2 P. Therefore, new kinetic energy K' = (1.2 P)² / (2m) = 1.44 K. The percentage increase is (1.44 - 1) × 100% = 44%.",
    "subject": "Physics",
    "chapter": "Work, Energy and Power",
    "paper": null
  },
  {
    "id": "CEE-PHY-MEC-003",
    "q": "A particle moves in a circle of radius r with constant speed v. The acceleration of the particle is directed:",
    "options": [
      "Tangentially along the direction of motion",
      "Radially inward towards the centre with magnitude v²/r",
      "Radially outward from the centre with magnitude v²/r",
      "Zero because speed is constant"
    ],
    "answer": 1,
    "explanation": "In uniform circular motion, although the speed is constant, the direction of velocity continuously changes. This results in centripetal acceleration directed radially inward towards the centre of curvature, with magnitude a_c = v²/r.",
    "subject": "Physics",
    "chapter": "Circular Motion",
    "paper": null
  },
  {
    "id": "CEE-PHY-MEC-004",
    "q": "Two masses m and 4m are moving with equal kinetic energies. The ratio of the magnitudes of their linear momenta is:",
    "options": [
      "1 : 2",
      "1 : 4",
      "1 : 1",
      "2 : 1"
    ],
    "answer": 0,
    "explanation": "Linear momentum P = √(2mK). For equal kinetic energies K, P is directly proportional to √m. Hence, P1 / P2 = √(m / 4m) = 1 / 2, giving the ratio 1 : 2.",
    "subject": "Physics",
    "chapter": "Laws of Motion",
    "paper": null
  },
  {
    "id": "CEE-PHY-MEC-005",
    "q": "A bullet of mass 10 g leaves a rifle with a velocity of 400 m/s. If the mass of the rifle is 4 kg, what is the recoil velocity of the rifle?",
    "options": [
      "-1 m/s",
      "-2 m/s",
      "-4 m/s",
      "-0.5 m/s"
    ],
    "answer": 0,
    "explanation": "By conservation of linear momentum: m_bullet × v_bullet + m_rifle × v_recoil = 0. Converting 10 g to 0.01 kg: (0.01 kg × 400 m/s) + (4 kg × v_recoil) = 0 => 4 + 4(v_recoil) = 0 => v_recoil = -1 m/s (opposite to bullet's direction).",
    "subject": "Physics",
    "chapter": "Laws of Motion",
    "paper": null
  }
];
