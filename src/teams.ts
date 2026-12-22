import type { Team } from "./types"

export type LeagueId = "ID" | "PH" | "MY" | "MCC"

export interface LeagueTeam extends Team {
  league: LeagueId
  seasons?: number[]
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

const bothSeasons = [17, 18]

export const TEAMS: LeagueTeam[] = [
  {
    league: "MY",
    id: "AC",
    name: "AC Esports",
    logo: logo("ac"),
    seasons: bothSeasons,
  },
  {
    league: "ID",
    id: "AE",
    name: "Alter Ego Esports",
    logo: logo("ae"),
    seasons: bothSeasons,
  },
  {
    league: "MCC",
    id: "AF",
    name: "Aura Farmers",
    logo: logo("af"),
    logoDark: negatedLogo("af"),
    seasons: [17],
  },
  {
    league: "PH",
    id: "APBR",
    name: "AP.Bren",
    logo: logo("apbren"),
    seasons: bothSeasons,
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
    seasons: bothSeasons,
  },
  {
    league: "MY",
    id: "BTRM",
    name: "Bigetron MY by VIT",
    ...bigetronLogo,
    seasons: bothSeasons,
  },
  {
    league: "ID",
    id: "BTR",
    name: "Bigetron by Vitality",
    ...bigetronLogo,
    seasons: bothSeasons,
  },
  {
    league: "MCC",
    id: "CH",
    name: "CyberHero",
    logo: logo("ch"),
    logoDark: negatedLogo("ch"),
    seasons: bothSeasons,
  },
  {
    league: "ID",
    id: "DEWA",
    name: "Dewa United Esports",
    logo: logo("dewa"),
    seasons: bothSeasons,
  },
  {
    league: "ID",
    id: "EVOS",
    name: "EVOS Esports",
    logo: logo("evos"),
    seasons: bothSeasons,
  },
  {
    league: "MCC",
    id: "FRZ",
    name: "FORZE Esports",
    logo: logo("forze_lightmode"),
    logoDark: logo("forze"),
    seasons: [17],
  },
  {
    league: "ID",
    id: "GEEK",
    name: "Geek Fam ID",
    logo: logo("geek"),
    seasons: bothSeasons,
  },
  {
    league: "MY",
    id: "iG",
    name: "Invictus Gaming",
    logo: logo("invictus"),
    logoDark: negatedLogo("invictus"),
    seasons: bothSeasons,
  },
  {
    league: "MCC",
    id: "LVL",
    name: "Level UP",
    logo: logo("level_up"),
  },
  {
    league: "MCC",
    id: "MAG",
    name: "Magic",
    logo: logo("magic"),
    seasons: [17],
  },
  {
    league: "ID",
    id: "NAVI",
    name: "Natus Vincere",
    logo: logo("navi_lightmode"),
    logoDark: logo("navi_darkmode"),
    seasons: bothSeasons,
  },
  {
    league: "MCC",
    id: "OMNX",
    name: "Omnix",
    logo: logo("omnix"),
    logoDark: negatedLogo("omnix"),
  },
  {
    league: "ID",
    id: "ONIC",
    name: "ONIC Esports",
    logo: logo("onic_lightmode"),
    logoDark: logo("onic"),
    seasons: bothSeasons,
  },
  {
    league: "PH",
    id: "ONIC",
    name: "ONIC Philippines",
    logo: logo("onph_lightmode"),
    logoDark: logo("onph"),
    seasons: bothSeasons,
  },
  {
    league: "MCC",
    id: "RKZ",
    name: "RAKUZAN",
    logo: logo("rkz"),
    logoDark: negatedLogo("rkz"),
  },
  {
    league: "ID",
    id: "RRQ",
    name: "RRQ Hoshi",
    ...rrqLogo,
    seasons: bothSeasons,
  },
  {
    league: "MY",
    id: "RRQ",
    name: "RRQ Tora",
    ...rrqLogo,
    seasons: bothSeasons,
  },
  {
    league: "MCC",
    id: "RUNE",
    name: "Rune Eaters",
    logo: logo("rune"),
    logoDark: negatedLogo("rune"),
  },
  {
    league: "MY",
    id: "SRG",
    name: "Selangor Red Giant",
    logo: logo("srg"),
    seasons: bothSeasons,
  },
  {
    league: "PH",
    id: "OMG",
    name: "Smart Omega",
    logo: logo("omega_lightmode"),
    logoDark: logo("omega_darkmode"),
    seasons: bothSeasons,
  },
  {
    league: "PH",
    id: "FLCN",
    name: "Team Falcons PH",
    logo: logo("falcons"),
    seasons: bothSeasons,
  },
  {
    league: "MY",
    id: "FL",
    name: "Team Flash",
    logo: logo("flash"),
    seasons: bothSeasons,
  },
  {
    league: "ID",
    id: "TLID",
    name: "Team Liquid ID",
    ...liquidLogo,
    seasons: bothSeasons,
  },
  {
    league: "PH",
    id: "TLPH",
    name: "Team Liquid PH",
    ...liquidLogo,
    seasons: bothSeasons,
  },
  {
    league: "MY",
    id: "TR",
    name: "Team Rey",
    logo: logo("tr"),
    seasons: bothSeasons,
  },
  {
    league: "MCC",
    id: "TS",
    name: "Team Spirit",
    logo: logo("ts"),
    logoDark: negatedLogo("ts"),
    seasons: bothSeasons,
  },
  {
    league: "MY",
    id: "VMS",
    name: "Team Vamos",
    logo: logo("vamos_lightmode"),
    logoDark: logo("vamos_darkmode"),
    seasons: bothSeasons,
  },
  {
    league: "MCC",
    id: "YNDX",
    name: "Team Yandex",
    logo: logo("team_yandex_lightmode"),
    logoDark: logo("team_yandex_darkmode"),
    seasons: bothSeasons,
  },
  {
    league: "PH",
    id: "TNC",
    name: "TNC Pro Team",
    logo: logo("tnc"),
    seasons: bothSeasons,
  },
  {
    league: "PH",
    id: "TWIS",
    name: "Twisted Minds PH",
    logo: paddedLogo("twisted", 93),
    seasons: bothSeasons,
  },
  {
    league: "MCC",
    id: "VP",
    name: "Virtus.pro",
    logo: logo("virtus"),
    seasons: [17],
  },
  {
    league: "MCC",
    id: "VRSO",
    name: "Verso Time",
    logo: logo("verso"),
    logoDark: negatedLogo("verso"),
    seasons: [17],
  },
]

const toTeam = ({ id, name, logo, logoDark }: LeagueTeam): Team => ({
  id,
  name,
  logo,
  logoDark,
})

const teamSeasons = (team: LeagueTeam): number[] => team.seasons ?? [18]

const teamsByLeagueSeason = new Map<string, Team[]>()
for (const team of TEAMS) {
  for (const season of teamSeasons(team)) {
    const key = `${team.league}:${season}`
    const list = teamsByLeagueSeason.get(key) ?? []
    list.push(toTeam(team))
    teamsByLeagueSeason.set(key, list)
  }
}

/** Default (current season) teams per league, kept for static consumers. */
export const TEAMS_BY_LEAGUE: Record<LeagueId, Team[]> = {
  ID: TEAMS.filter(
    (team) => team.league === "ID" && teamSeasons(team).includes(18)
  ).map(toTeam),
  PH: TEAMS.filter(
    (team) => team.league === "PH" && teamSeasons(team).includes(18)
  ).map(toTeam),
  MY: TEAMS.filter(
    (team) => team.league === "MY" && teamSeasons(team).includes(18)
  ).map(toTeam),
  MCC: TEAMS.filter(
    (team) => team.league === "MCC" && teamSeasons(team).includes(18)
  ).map(toTeam),
}

export const getTeamsForLeague = (leagueId: string, season: number): Team[] =>
  teamsByLeagueSeason.get(`${leagueId}:${season}`) ?? []
