const PUBLISHERS = {
  "apnews.com": "Associated Press",
  "reuters.com": "Reuters",
  "bbc.com": "BBC",
  "bbc.co.uk": "BBC",
  "theguardian.com": "The Guardian",
  "nytimes.com": "The New York Times",
  "washingtonpost.com": "The Washington Post",
  "npr.org": "NPR",
  "nbcnews.com": "NBC News",
  "cbsnews.com": "CBS News",
  "abcnews.go.com": "ABC News",
  "cnn.com": "CNN",
  "pbs.org": "PBS",
  "latimes.com": "Los Angeles Times",
  "wsj.com": "The Wall Street Journal",
  "usnews.com": "U.S. News",
  "usatoday.com": "USA Today",
  "thehill.com": "The Hill",
  "time.com": "TIME",
  "forbes.com": "Forbes",
  "bloomberg.com": "Bloomberg",
  "cnbc.com": "CNBC",
  "abc.net.au": "ABC Australia",
  "cbc.ca": "CBC",
  "abc7news.com": "ABC7 News",
  "people.com": "People",
  "variety.com": "Variety",
  "hollywoodreporter.com": "The Hollywood Reporter",
  "sky.com": "Sky News",
  "tg24.sky.it": "Sky TG24",
  "abc.es": "ABC España",
  "elpais.com": "El País",
  "rtve.es": "RTVE",
  "lavanguardia.com": "La Vanguardia",
  "elconfidencial.com": "El Confidencial",
  "infobae.com": "Infobae",
  "clarin.com": "Clarín",
  "lanacion.com.ar": "La Nación",
  "ansa.it": "ANSA",
  "rainews.it": "Rai News",
  "ilpost.it": "Il Post",
  "corriere.it": "Corriere della Sera",
  "repubblica.it": "la Repubblica",
  "lastampa.it": "La Stampa",
  "ilsole24ore.com": "Il Sole 24 Ore",
  "ilfattoquotidiano.it": "Il Fatto Quotidiano",
  "tgcom24.mediaset.it": "TGcom24",
  "adnkronos.com": "Adnkronos",
  "agi.it": "AGI",
  "lemonde.fr": "Le Monde",
  "france24.com": "France 24",
  "franceinfo.fr": "Franceinfo",
  "rfi.fr": "RFI",
  "lefigaro.fr": "Le Figaro",
  "radiofrance.fr": "Radio France",
  "euronews.com": "Euronews",
  "dw.com": "Deutsche Welle",
  "spiegel.de": "Der Spiegel",
  "tagesschau.de": "Tagesschau",
  "zeit.de": "Die Zeit",
  "sueddeutsche.de": "Süddeutsche Zeitung",
  "globo.com": "Globo",
  "uol.com.br": "UOL",
  "estadao.com.br": "Estadão",
  "publico.pt": "Público",
  "rtp.pt": "RTP",
  "aljazeera.com": "Al Jazeera",
  "justice.gov": "Dipartimento di giustizia degli Stati Uniti",
  "uscourts.gov": "Tribunali federali degli Stati Uniti",
  "supremecourt.gov": "Corte suprema degli Stati Uniti",
  "pacourts.us": "Tribunali della Pennsylvania",
  "cps.gov.uk": "Crown Prosecution Service",
  "judiciary.uk": "Judiciary of England and Wales",
  "courdecassation.fr": "Cour de cassation",
  "cortedicassazione.it": "Corte di cassazione"
};

const MARKETS = [
  [
    "us",
    "en",
    "en-US",
    "trial OR conviction OR acquittal OR appeal OR charges OR investigation"
  ],
  [
    "it",
    "it",
    "it-IT",
    "processo OR condanna OR assoluzione OR indagine OR archiviazione"
  ],
  [
    "es",
    "es",
    "es-ES",
    "juicio OR condena OR absolución OR investigación OR archivo"
  ],
  [
    "fr",
    "fr",
    "fr-FR",
    "procès OR condamnation OR acquittement OR enquête OR appel"
  ],
  [
    "de",
    "de",
    "de-DE",
    "Strafverfahren OR Verurteilung OR Freispruch OR Ermittlungen"
  ],
  [
    "br",
    "pt",
    "pt-BR",
    "julgamento OR condenação OR absolvição OR investigação"
  ]
];

const STATUS_RULES = [
  [
    "Condanna definitiva",
    "condanna definitiv|condannat.{0,30}in via definitiva|condena firme|condamnation definitive"
  ],
  [
    "Condanna confermata",
    "upholds?.{0,55}conviction|conviction.{0,30}upheld|(?:fails? to|loses? (?:bid|appeal) to) overturn.{0,38}conviction|(?:confirma|conferma|confirme).{0,35}(?:condena|condanna|condamnation)"
  ],
  [
    "Condanna annullata",
    "overturn(?:s|ed).{0,55}conviction|conviction.{0,26}(?:overturned|vacated|thrown out|quashed)|annull[a-z]+.{0,30}condanna|condanna.{0,15}annullata|condamnation.{0,20}annulee|anula.{0,30}condena"
  ],
  [
    "Processo senza verdetto",
    "\\bmistrial\\b"
  ],
  [
    "Assoluzione",
    "\\bacquits?\\b|\\bacquitted\\b|\\bnot guilty\\b|assolt[oa]|\\bassolve\\b|absuelt[oa]|\\babsuelve\\b|acquitte[e]?\\b|\\bfreispruch\\b|absolvid[oa]"
  ],
  [
    "Archiviazione",
    "charges?.{0,25}(?:dropped|dismissed)|drops? (?:the )?charges|\\barchiviat[oa]\\b|archiviazion[ei]|classement sans suite|archiva.{0,20}(?:caso|causa)"
  ],
  [
    "Condanna non definitiva",
    "condannat[oa].{0,24}primo grado|condanna.{0,18}primo grado"
  ],
  [
    "Condanna riportata",
    "\\bsentenced to\\b|\\bconvicted of\\b|\\bfound guilty\\b|\\bconvicts\\b|condannat[oa]\\b|condenad[oa]\\b|condamne[e]? a\\b|\\bverurteilt\\b"
  ],
  [
    "Verso il processo",
    "\\bindicted\\b|\\bcharged with\\b|\\bstands trial\\b|\\btrial begins\\b|\\brinviat[oa] a giudizio\\b|\\bimputat[oa]\\b|procesad[oa]\\b|mis en examen|\\bangeklagt\\b|\\bdenunciad[oa] por\\b"
  ],
  [
    "Indagine riportata",
    "under (?:criminal |police )?investigation|investigated for|\\bindagat[oa]\\b|\\binvestigad[oa]\\b|enquete ouverte|ermittlungen gegen"
  ]
];

const LEGAL = new RegExp("\\b(?:criminal|sex(?:ual)? assault|sex(?:ual)? abuse|fraud|assault|rape|raped|robbery|theft|bribery|murder|manslaughter|conviction|convicted|acquittal|acquitted|indicted|sentenced|guilty|mistrial|condann\\w+|assolt\\w+|assoluzione|patteggi\\w+|stupr\\w+|rapin\\w+|omicid\\w+|truff\\w+|violenza sessuale|conden\\w+|absuel\\w+|violacion|abuso sexual|fraude|estafa|condamn\\w+|acquit\\w+|viol|agression sexuelle|proces penal|droit penal|verurteil\\w+|freispruch|straf\\w+|condenacao|estupro|roubo|homicidio)\\b");

const NON_OUTCOME = new RegExp("\\b(?:seeks to|could be|may be|might be|could face|may face|if found|should be|bid to|asks court to|risk of|rischia|potrebbe|chiest[oa] (?:la )?condanna|solicita|pourrait)\\b");

const JS_STRING = "\"(?:[^\"\\\\]|\\\\.)*\"";

const DESTINATION = new RegExp("<a\\b[^>]*\\bclass=\"destination[^\"]*\"[^>]*\\bhref=\"([^\"]+)\"");

const CIVIL = new RegExp("\\b(?:civil (?:case|court|trial|lawsuit|jury|suit|verdict)|in sede civile|tribunale civile|jugement civil|proces civil|justica civil|prozess zivile)\\b");

const DAMAGES = new RegExp("\\b(?:pay (?:damages|compensation|[^.]{0,20} million)|risarc(?:ire|imento|imenti)|verser.{0,30}millions|pagar.{0,30}milh(?:oes|ao)|dommages.interets|schadensersatz)\\b");

const OTHER_SUBJECT = new RegExp("\\b(?:lawyer|accuser|victim|wife|husband|partner|producer|director|manager|avvocato|moglie|marito|accusatrice|socio|socia)\\b");

const DATE_IN_PATH = new RegExp("/(20\\d{2})/(\\d{2})/(\\d{2})(?:/|$)");

const PROFILE_LANGUAGES = [
  "en",
  "it",
  "es",
  "fr",
  "de",
  "pt"
];

const PROFILE_ROLES = {
  "actor": "attore",
  "actress": "attrice",
  "filmmaker": "regista",
  "comedian": "comico",
  "entertainer": "artista",
  "musician": "musicista",
  "singer": "cantante",
  "rapper": "rapper",
  "businesswoman": "imprenditrice",
  "businessman": "imprenditore",
  "entrepreneur": "imprenditore",
  "writer": "scrittore",
  "journalist": "giornalista",
  "politician": "politico",
  "basketball player": "cestista",
  "football player": "giocatore di football",
  "footballer": "calciatore",
  "scientist": "scienziato",
  "lawyer": "avvocato",
  "television personality": "personaggio televisivo",
  "tv personality": "personaggio televisivo",
  "president": "presidente",
  "financier": "finanziere",
  "imprenditore": "imprenditore",
  "imprenditrice": "imprenditrice",
  "politico": "politico",
  "attore": "attore",
  "attrice": "attrice",
  "cantante": "cantante",
  "acteur": "attore",
  "actrice": "attrice",
  "empresario": "imprenditore",
  "empresaria": "imprenditrice",
  "escritor": "scrittore",
  "politiker": "politico",
  "schauspieler": "attore",
  "atriz": "attrice"
};

export { PUBLISHERS, MARKETS, STATUS_RULES, LEGAL, NON_OUTCOME, JS_STRING, DESTINATION, CIVIL, DAMAGES, OTHER_SUBJECT, DATE_IN_PATH, PROFILE_LANGUAGES, PROFILE_ROLES };
