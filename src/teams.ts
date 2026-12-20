import type { Team } from "./types"

export type LeagueId = "ID" | "PH" | "MY" | "MCC"

export interface LeagueTeam extends Team {
  league: LeagueId
}

const cdnBase = `${window.location.origin}/cdn-cgi/image/f=webp/https://res.cloudinary.com/isans/image/upload`
const imgPre = `${cdnBase}/q_auto:eco,f_webp,h_75/teams/`

const logo = (file: string) => `${imgPre}${file}`
const paddedLogo = (file: string, width: number) =>
  `${cdnBase}/q_auto:eco,f_webp,h_75,w_${width},c_pad/teams/${file}`
const negatedLogo = (file: string) =>
  `${cdnBase}/q_auto:eco,f_webp,h_75,e_negate/teams/${file}`

const liquidLogo = {
  logo: logo("liquid_lightmode"),
  logoDark: logo("liquid_darkmode"),
}

const bigetronLogo = {
  logo: logo("btrvit"),
  logoDark: logo("btrvit_darkmode"),
}

const rrqLogo = {
  logo: paddedLogo("rrq", 97),
}

export const TEAMS: LeagueTeam[] = [
  {
    league: "MY",
    id: "AC",
    name: "AC Esports",
    logo: logo("ac"),
  },
  {
    league: "ID",
    id: "AE",
    name: "Alter Ego Esports",
    logo: logo("ae"),
  },
  {
    league: "PH",
    id: "APBR",
    name: "AP.Bren",
    logo: logo("apbren"),
  },
  {
    league: "MCC",
    id: "ARV",
    name: "Aurevia Team",
    logo: logo("aurevia"),
  },
  {
    league: "PH",
    id: "RORA",
    name: "Aurora Gaming PH",
    logo: logo("aurora"),
  },
  {
    league: "MY",
    id: "BTRM",
    name: "Bigetron MY by VIT",
    ...bigetronLogo,
  },
  {
    league: "ID",
    id: "BTR",
    name: "Bigetron by Vitality",
    ...bigetronLogo,
  },
  {
    league: "MCC",
    id: "CH",
    name: "CyberHero",
    logo: logo("ch_lightmode"),
    logoDark: logo("ch_darkmode"),
  },
  {
    league: "ID",
    id: "DEWA",
    name: "Dewa United Esports",
    logo: logo("dewa"),
  },
  {
    league: "ID",
    id: "EVOS",
    name: "EVOS Esports",
    logo: logo("evos"),
  },
  {
    league: "ID",
    id: "GEEK",
    name: "Geek Fam ID",
    logo: logo("geek"),
  },
  {
    league: "MY",
    id: "iG",
    name: "Invictus Gaming",
    logo: logo("invictus"),
    logoDark: negatedLogo("invictus"),
  },
  {
    league: "MCC",
    id: "LVL",
    name: "Level UP",
    logo: logo("level_up"),
  },
  {
    league: "ID",
    id: "NAVI",
    name: "Natus Vincere",
    logo: logo("navi_lightmode"),
    logoDark: logo("navi_darkmode"),
  },
  {
    league: "MCC",
    id: "OMNX",
    name: "Omnix",
    logo: logo("omnix_lightmode"),
    logoDark: logo("omnix_darkmode"),
  },
  {
    league: "ID",
    id: "ONIC",
    name: "ONIC Esports",
    logo: logo("onic_lightmode"),
    logoDark: logo("onic"),
  },
  {
    league: "PH",
    id: "ONIC",
    name: "ONIC Philippines",
    logo: logo("onph_lightmode"),
    logoDark: logo("onph"),
  },
  {
    league: "MCC",
    id: "RKZ",
    name: "RAKUZAN",
    logo: logo("rkz_lightmode"),
    logoDark: logo("rkz_darkmode"),
  },
  {
    league: "ID",
    id: "RRQ",
    name: "RRQ Hoshi",
    ...rrqLogo,
  },
  {
    league: "MY",
    id: "RRQ",
    name: "RRQ Tora",
    ...rrqLogo,
  },
  {
    league: "MCC",
    id: "RUNE",
    name: "Rune Eaters",
    logo: logo("rune_lightmode"),
    logoDark: logo("rune_darkmode"),
  },
  {
    league: "MY",
    id: "SRG",
    name: "Selangor Red Giant",
    logo: logo("srg"),
  },
  {
    league: "PH",
    id: "OMG",
    name: "Smart Omega",
    logo: logo("omega_lightmode"),
    logoDark: logo("omega_darkmode"),
  },
  {
    league: "PH",
    id: "FLCN",
    name: "Team Falcons PH",
    logo: logo("falcons"),
  },
  {
    league: "MY",
    id: "FL",
    name: "Team Flash",
    logo: logo("flash"),
  },
  {
    league: "ID",
    id: "TLID",
    name: "Team Liquid ID",
    ...liquidLogo,
  },
  {
    league: "PH",
    id: "TLPH",
    name: "Team Liquid PH",
    ...liquidLogo,
  },
  {
    league: "MY",
    id: "TR",
    name: "Team Rey",
    logo: logo("tr"),
  },
  {
    league: "MCC",
    id: "TS",
    name: "Team Spirit",
    logo: logo("ts_lightmode"),
    logoDark: logo("ts_darkmode"),
  },
  {
    league: "MY",
    id: "VMS",
    name: "Team Vamos",
    logo: logo("vamos_lightmode"),
    logoDark: logo("vamos_darkmode"),
  },
  {
    league: "MCC",
    id: "YNDX",
    name: "Team Yandex",
    logo: logo("team_yandex_lightmode"),
    logoDark: logo("team_yandex_darkmode"),
  },
  {
    league: "PH",
    id: "TNC",
    name: "TNC Pro Team",
    logo: logo("tnc"),
  },
  {
    league: "PH",
    id: "TWIS",
    name: "Twisted Minds PH",
    logo: paddedLogo("twisted", 93),
  },
]

export const TEAMS_BY_LEAGUE: Record<LeagueId, Team[]> = {
  ID: TEAMS.filter((team) => team.league === "ID"),
  PH: TEAMS.filter((team) => team.league === "PH"),
  MY: TEAMS.filter((team) => team.league === "MY"),
  MCC: TEAMS.filter((team) => team.league === "MCC"),
}
