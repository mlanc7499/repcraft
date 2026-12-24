// Fonts for the looks. next/font downloads them at build time and serves them from this site,
// so they work offline and no request goes to Google when the app runs. preload: false means a
// font file is only fetched when the chosen look actually uses it.
import { Inter, Space_Grotesk, Oswald, Fraunces, Nunito, JetBrains_Mono, Playfair_Display, DM_Sans, Poppins, Montserrat, Cormorant_Garamond, Jost, Archivo } from "next/font/google";

const inter = Inter({ subsets: ["latin"], display: "swap", preload: false, variable: "--f-inter" });
const space = Space_Grotesk({ subsets: ["latin"], display: "swap", preload: false, variable: "--f-space" });
const oswald = Oswald({ subsets: ["latin"], display: "swap", preload: false, variable: "--f-oswald" });
const fraunces = Fraunces({ subsets: ["latin"], display: "swap", preload: false, variable: "--f-fraunces" });
const nunito = Nunito({ subsets: ["latin"], display: "swap", preload: false, variable: "--f-nunito" });
const mono = JetBrains_Mono({ subsets: ["latin"], display: "swap", preload: false, variable: "--f-mono" });
const playfair = Playfair_Display({ subsets: ["latin"], display: "swap", preload: false, variable: "--f-playfair" });
const dmsans = DM_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--f-dmsans" });
const poppins = Poppins({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "500", "600", "700"], variable: "--f-poppins" });
const montserrat = Montserrat({ subsets: ["latin"], display: "swap", preload: false, variable: "--f-montserrat" });
const cormorant = Cormorant_Garamond({ subsets: ["latin"], display: "swap", preload: false, weight: ["500", "600", "700"], variable: "--f-cormorant" });
const archivo = Archivo({ subsets: ["latin"], display: "swap", preload: false, axes: ["wdth"], variable: "--f-archivo" });
const jost = Jost({ subsets: ["latin"], display: "swap", preload: false, variable: "--f-jost" });

export const fontVariables = [inter, space, oswald, fraunces, nunito, mono, playfair, dmsans, poppins, montserrat, cormorant, jost, archivo].map((f) => f.variable).join(" ");
