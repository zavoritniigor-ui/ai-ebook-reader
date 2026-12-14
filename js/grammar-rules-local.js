/* Rules panel: a simple search WITHOUT AI (owner 2026-12-14: «Потрібно зробити щоб пошук правил працював без аі коли вичерпано
 * ліміт»). When the AI request for «Знайти на сторінці» / «Шукати у виділеному» fails (the free AI limit, no answer), js/grammar-rules.js
 * falls back to these patterns: each topic that has a recognisable surface shape (auxiliary + participle, a fixed set of words,
 * typical endings) gets regular expressions (a string, or {src, capital: true} when the last word must start with a capital); topics that need meaning (word order of adjectives, sequence of tenses, …) have none
 * and the panel says that this rule needs AI. The result goes through the SAME gate as an AI reply (normalizeRuleMatches), so
 * highlighting, the list and the overlap rules are shared. It is a rough search: it may miss forms or catch look-alikes, and the
 * panel says so.
 *
 * Compound tenses don't need a subject pronoun ("Marie a mangé" gives "a mangé").
 * Pattern syntax (compiled once, flags "giu"): `~` = one run of spaces (a space, a no-break space or a tab — never a line break,
 * a fragment never crosses lines), `~?` = optional spaces; `{XX}` (two or more capitals) = a shared piece from RULES_LOCAL_PARTS. Every match must start and end on a word edge.
 */
const RULES_LOCAL_PARTS = {
    // French
    FS: String.raw`(?:(?:je|tu|il|elle|on|nous|vous|ils|elles)~|j['’])`,               // subject pronoun, "j’" glued
    FNE: String.raw`(?:ne~|n['’])?`,
    FREFL: String.raw`(?:(?:me|te|se|nous|vous)~|[mts]['’])?`,
    FNEG2: String.raw`(?:~(?:pas|plus|jamais|rien|point|guère))?`,
    FPP: String.raw`(?:été|eu|fait|faite|faits|faites|dit|dite|dits|dites|mis|mise|mises|pris|prise|prises|vu|vue|vus|vues|su|pu|dû|bu|lu|cru|connu|connue|reçu|reçue|vécu|mort|morte|morts|né|née|nés|nées|venu|venue|venus|venues|offert|ouvert|ouverte|écrit|écrite|voulu|fallu|plu|assis|assise|couru|tenu|tenue|(?!(?:que|qui|lui|plus|jamais|ici|aussi|parmi|depuis|puis|mais|tous|nous|vous|sous|tu|du|vu)(?!\p{L}))\p{L}+(?:é|ée|és|ées|i|ie|is|ies|u|ue|us|ues|it|ite|its|ites|ert|erte|erts|ertes|int|inte|ints|intes))`,
    FINF: String.raw`(?:(?:me~|te~|se~|nous~|vous~|le~|la~|les~|lui~|leur~|[mtsl]['’]|y~|en~)?\p{L}+(?:er|ir|re|oir))`,
    FMOD: String.raw`(?:peux|peut|pouvons|pouvez|peuvent|pouvais|pouvait|pouvions|pouviez|pouvaient|pourrais|pourrait|pourrions|pourriez|pourraient|pourrai|pourra|veux|veut|voulons|voulez|veulent|voulais|voulait|voudrais|voudrait|voudrions|voudriez|voudraient|dois|doit|devons|devez|doivent|devais|devait|devrais|devrait|devrions|devriez|devraient|devra|sais|sait|savons|savez|savent|faut|fallait|faudra|faudrait)`,
    // English
    ES: String.raw`(?:I|you|he|she|it|we|they)`,
    EPP: String.raw`(?:been|done|gone|seen|taken|given|eaten|written|known|made|said|had|got|gotten|found|told|bought|brought|thought|come|become|run|begun|broken|spoken|chosen|forgotten|left|lost|met|read|put|sent|spent|won|sold|paid|kept|felt|heard|held|built|understood|taught|caught|fought|slept|stood|worn|driven|ridden|flown|grown|drawn|shown|thrown|fallen|sung|drunk|swum|hidden|bitten|woken|cut|hit|let|set|shut|hurt|cost|born|\p{L}{2,}ed)`,
    EPAST: String.raw`(?:went|saw|took|came|made|said|got|gave|found|told|bought|brought|thought|wrote|ate|began|knew|had|was|were|did|left|felt|met|ran|sat|stood|spoke|broke|chose|drove|fell|flew|forgot|grew|heard|held|kept|lost|meant|paid|sent|slept|sold|spent|taught|understood|won|wore|caught|fought|built|drank|swam|sang|became|\p{L}{2,}ed)`,
    EAUX: String.raw`(?:do|does|did|am|is|are|was|were|have|has|had|can|could|will|would|should|shall|may|might|must)`,
};
const RULES_LOCAL_SRC = {
    fr: {
        'present': [String.raw`{FS}{FNE}{FREFL}(?!(?:ne|y|en|le|la|les|lui|leur|pas|me|te|se|nous|vous|\p{L}['’]|\p{L}+(?:ais|ait|aient|ions|iez|rai|ras|rons|rez|ront))(?!\p{L}))\p{L}+(?!['’])`],
        'passe-compose': [String.raw`(?:{FS})?{FNE}{FREFL}(?:ai|as|a|avons|avez|ont|suis|es|est|sommes|êtes|sont){FNEG2}~{FPP}`],
        'imparfait': [String.raw`{FS}{FNE}{FREFL}(?!(?:vais|fais|fait|sais|sait|mais|tais|tait|plais|plait|nais|nait|connais|connait|parais|parait|lions)(?!\p{L}))(?:étais|était|étions|étiez|étaient|avais|avait|avions|aviez|avaient|\p{L}+(?<!r)(?:ais|ait|aient|ions|iez))`],
        'plus-que-parfait': [String.raw`(?:{FS})?{FNE}{FREFL}(?:avais|avait|avions|aviez|avaient|étais|était|étions|étiez|étaient){FNEG2}~{FPP}`],
        'passe-simple': [String.raw`(?:il|elle|on|ils|elles)~{FNE}{FREFL}(?:fut|furent|fit|firent|eut|eurent|vint|vinrent|tint|prit|prirent|mit|mirent|naquit|mourut|dut|put|sut|voulut|vit|virent|\p{L}+(?:èrent|irent|urent|âmes|âtes|îmes|îtes|ûmes|ûtes))`],
        'futur-simple': [String.raw`{FS}{FNE}{FREFL}(?:serai|seras|sera|serons|serez|seront|aurai|auras|aura|aurons|aurez|auront|irai|iras|ira|irons|irez|iront|\p{L}+r(?:ai|as|a|ons|ez|ont))`],
        'futur-anterieur': [String.raw`(?:{FS})?{FNE}{FREFL}(?:aurai|auras|aura|aurons|aurez|auront|serai|seras|sera|serons|serez|seront){FNEG2}~{FPP}`],
        'futur-proche': [String.raw`{FS}{FNE}{FREFL}(?:vais|vas|va|allons|allez|vont|allais|allait|allaient){FNEG2}~{FINF}`],
        'passe-recent': [String.raw`(?:viens|vient|venons|venez|viennent|venais|venait|venaient)~d(?:e~|['’]){FINF}`],
        'en-train-de': [String.raw`en~train~d(?:e~|['’]){FINF}`],
        'conditionnel-present': [String.raw`{FS}{FNE}{FREFL}\p{L}+r(?:ais|ait|ions|iez|aient)`],
        'conditionnel-passe': [String.raw`(?:{FS})?{FNE}{FREFL}(?:aurais|aurait|aurions|auriez|auraient|serais|serait|serions|seriez|seraient){FNEG2}~{FPP}`],
        'hypothese-si': [String.raw`(?:si~(?:(?:je|tu|il|elle|on|nous|vous|ils|elles)~|j['’])|s['’]ils?~){FNE}{FREFL}\p{L}+`],
        'subjonctif-present': [String.raw`qu(?:e~|['’]){FS}{FNE}{FREFL}(?:sois|soit|soyons|soyez|soient|aie|aies|ait|ayons|ayez|aient|fasse|fasses|fassions|fassiez|fassent|puisse|puisses|puissions|puissiez|puissent|sache|saches|sachions|sachiez|sachent|aille|ailles|aillent|veuille|veuilles|veuillent|\p{L}+(?:e|es|ent|ions|iez))`],
        'subjonctif-passe': [String.raw`qu(?:e~|['’]){FS}{FNE}{FREFL}(?:aie|aies|ait|ayons|ayez|aient|sois|soit|soyons|soyez|soient){FNEG2}~{FPP}`],
        'imperatif': [String.raw`\p{L}+-(?:moi|toi|le|la|les|lui|leur|nous|vous|en|y)(?:-(?:le|la|les|lui|leur|en|y|moi|toi|nous|vous))?`],
        'infinitif': [String.raw`(?:pour|sans|afin~de|avant~de|au~lieu~de)~(?:ne~pas~)?{FINF}`, String.raw`{FMOD}{FNEG2}~{FINF}`],
        'participe-present-gerondif': [String.raw`en~(?:(?:me|te|se|nous|vous|le|la|les|lui|leur|y|en)~|[mtsl]['’])?\p{L}{2,}ant`],
        'voix-passive': [String.raw`(?:a|ont|avait|avaient|aura|auront|aurait|auraient)~été~{FPP}`, String.raw`(?:suis|es|est|sommes|êtes|sont|étais|était|étaient|sera|seront|serait|seraient|être)~{FPP}~par`],
        'verbes-pronominaux': [String.raw`(?:je~{FNE}(?:me~|m['’])|tu~{FNE}(?:te~|t['’])|(?:il|elle|on|ils|elles)~{FNE}(?:se~|s['’])|nous~{FNE}nous~|vous~{FNE}vous~)\p{L}+`],
        'verbes-modaux': [String.raw`{FMOD}{FNEG2}~{FINF}`],
        'discours-indirect': [String.raw`(?:dit|dis|disait|disent|a~dit|demande|demandé|demandait|répond|répondu|explique|expliqué|annonce|annoncé|raconte|raconté)~(?:que|qu['’]|si|s['’]il|ce~que|ce~qui|où|quand|comment|pourquoi)`],
        'accord-participe-etre': [String.raw`(?:{FS})?{FNE}{FREFL}(?:suis|es|est|sommes|êtes|sont|étais|était|étions|étiez|étaient|serai|sera|seront){FNEG2}~(?!(?:plus|tous|nous|vous|sous|lui|qui|que|cette|toute|vite)(?!\p{L}))\p{L}+(?:ée|ées|és|ies|ie|ues|ue|us|ises|ise|tes|te)`],
        'accord-participe-avoir': [String.raw`(?:l['’]|les~|la~|que~|qu['’])(?:ai|as|a|avons|avez|ont|avais|avait|avaient|aurai|aura){FNEG2}~\p{L}+(?:ée|ées|és|ies|ie|ues|ue|ises|ise|tes|te|tes)`],
        'pluriel-noms': [String.raw`(?:les|des|ces|mes|tes|ses|nos|vos|leurs|plusieurs|quelques|deux|trois|quatre|cinq|dix)~\p{L}+(?:s|x)`],
        'article-defini': [String.raw`(?<!(?:je|tu|il|elle|on|nous|vous|ils|elles|ne)~)(?:le|la|les)~(?!(?:plus|moins)(?!\p{L}))\p{L}+`, String.raw`(?<!(?:je|tu|il|elle|on|nous|vous|ils|elles|ne)~)l['’]\p{L}+`],
        'article-indefini': [String.raw`(?:un|une)~\p{L}+`],
        'article-partitif': [String.raw`(?:du|de~la|de~l['’])\p{L}*(?:~\p{L}+)?`],
        'contractions': [String.raw`(?:au|aux|du)~\p{L}+`],
        'possessifs': [String.raw`(?:mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|votre|vos|leurs)~\p{L}+`, String.raw`(?:le|la|les)~(?:mien|mienne|miens|miennes|tien|tienne|tiens|tiennes|sien|sienne|siens|siennes|nôtre|nôtres|vôtre|vôtres|leur|leurs)`],
        'demonstratifs': [String.raw`(?:ce~(?!(?:que|qui|dont|sont|soit|serait|fut|ne)(?!\p{L}))|cet~|cette~|ces~)\p{L}+(?:-(?:ci|là))?`, String.raw`(?:celui|celle|ceux|celles)(?:-(?:ci|là))?`, String.raw`(?:ceci|cela)`],
        'quantite': [String.raw`(?:beaucoup|peu|assez|trop|plus|moins|autant|tant|un~peu)~d(?:e~|['’])\p{L}+`, String.raw`(?:la~plupart~des|un~kilo~d(?:e|['’])|une~bouteille~d(?:e|['’])|un~verre~d(?:e|['’])|une~tasse~d(?:e|['’]))~?\p{L}+`],
        'comparatif': [String.raw`(?:plus|moins|aussi|autant)~(?:d(?:e~|['’]))?\p{L}+~qu(?:e|['’])`, String.raw`(?:meilleur|meilleure|meilleurs|meilleures|mieux|pire|pires)~qu(?:e|['’])`],
        'superlatif': [String.raw`(?:le|la|les)~(?:plus|moins)~\p{L}+`, String.raw`(?:le|la|les)~(?:meilleur|meilleure|meilleurs|meilleures|mieux|pire|pires)`],
        'adverbes-ment': [String.raw`(?!(?:gouvernement|appartement|logement|département|événement|évènement|élément|monument|document|instrument|argument|mouvement|changement|sentiment|médicament|comportement|enseignement|développement|traitement|bâtiment|aliment|ciment|régiment|compliment|supplément|segment|fragment|jument|serment|tourment|paiement|renseignement|commencement|établissement|rassemblement|équipement|environnement|vêtement|jugement|rendement|testament|parlement|règlement|moment|commandement|divertissement|investissement|engagement|événements|éléments)(?!\p{L}))\p{L}{2,}(?:amment|emment|ément|ement|iment|ument|ûment)`],
        'pronoms-sujets': [String.raw`(?:je|j['’]|tu|il|elle|on|ils|elles)(?=~|\p{L})`],
        'pronoms-cod': [String.raw`(?:je|tu|il|elle|on|nous|vous|ils|elles)~{FNE}(?:le~|la~|les~|l['’])\p{L}+`],
        'pronoms-coi': [String.raw`(?:je|tu|il|elle|on|nous|vous|ils|elles)~{FNE}(?:lui|leur)~\p{L}+`],
        'pronoms-y-en': [String.raw`(?:(?:je|tu|il|elle|on|nous|vous|ils|elles)~(?:ne~)?|j['’]|n['’])(?:y|en)~\p{L}+`, String.raw`(?:j|n)['’](?:y|en)~?\p{L}*`],
        'pronoms-relatifs': [String.raw`(?<=\p{L}~)(?:qui|dont|lequel|laquelle|lesquels|lesquelles|auquel|auxquels|auxquelles|duquel|desquels|desquelles)`, String.raw`(?<=\p{L}~)où(?=~)`],
        'pronoms-toniques': [String.raw`(?:avec|pour|chez|sans|à|de|par|sur|devant|derrière|entre|vers|contre|que|c['’]est|et)~(?:moi|toi|lui|elle|nous|vous|eux|elles)(?:-mêmes?)?`],
        'double-pronoms': [String.raw`(?:me|te|se|nous|vous)~(?:(?:le|la|les)~|l['’])\p{L}+`, String.raw`(?:le|la|les)~(?:lui|leur)`, String.raw`(?:m|t|s|l)['’]en|(?:lui|leur|nous|vous)~en`, String.raw`(?:le|la|les)~y|l['’]y`],
        'pronoms-interrogatifs': [String.raw`(?:qu['’]est-ce~qu(?:e|i|['’])|qui~est-ce~qu(?:e|i|['’])|lequel|laquelle|lesquels|lesquelles|quoi|qui|(?<!est-ce~)que)(?=[^.!?\n]*\?)`],
        'negation': [String.raw`(?:ne~|n['’])(?:[\p{L}'’-]+~){0,3}?(?:pas|plus|jamais|rien|personne|aucun|aucune|guère|point|nulle~part|ni)`],
        'ne-que-restriction': [String.raw`(?:ne~|n['’])(?:[\p{L}'’-]+~){0,3}?qu(?:e|['’])`],
        'interrogation': [String.raw`est-ce~qu(?:e|['’])`, String.raw`\p{L}+-(?:t-)?(?:je|tu|il|elle|on|nous|vous|ils|elles)(?=[^.!\n]*\?)`],
        'mise-en-relief': [String.raw`c['’]est~(?:[\p{L}'’-]+~){1,5}?qu(?:i|e|['’])`, String.raw`ce~qu(?:i|e|['’])(?:[\p{L}'’-]+~?){1,6}?,~c['’]est`],
        'conjonctions-subordination': [String.raw`(?:parce~que|parce~qu['’]|puisque|puisqu['’]|lorsque|lorsqu['’]|quand|bien~que|bien~qu['’]|quoique|pour~que|pour~qu['’]|afin~que|afin~qu['’]|avant~que|avant~qu['’]|après~que|jusqu['’]à~ce~que|pendant~que|tandis~que|alors~que|dès~que|si~bien~que|de~sorte~que|à~condition~que|sans~que)`],
        'connecteurs-logiques': [String.raw`(?:d['’]abord|ensuite|puis|enfin|cependant|pourtant|néanmoins|toutefois|donc|ainsi|par~conséquent|en~effet|en~revanche|par~contre|de~plus|en~outre|d['’]ailleurs|finalement|bref|en~fait|au~contraire|c['’]est~pourquoi|premièrement|deuxièmement)`],
        'proposition-relative': [String.raw`(?<=\p{L}~)(?:qui|dont|où|lequel|laquelle|lesquels|lesquelles)~(?:[\p{L}'’-]+~){0,3}[\p{L}'’-]+`],
        'depuis-il-y-a-pendant': [String.raw`(?:depuis|pendant|il~y~a|ça~fait|cela~fait)~(?:\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quinze|vingt|trente|cent|quelques|plusieurs|longtemps|toujours|des)(?:~\p{L}+)?`, String.raw`depuis~(?:le|la|les|l['’]|ce|cette|mon|ma|son|sa)~?\p{L}+`],
        'marqueurs-temps': [String.raw`(?:hier|aujourd['’]hui|demain|maintenant|avant-hier|après-demain|autrefois|bientôt|déjà|souvent|parfois|toujours|tout~à~l['’]heure|tout~de~suite|ce~matin|ce~soir|cette~semaine|(?:la~semaine|l['’]année|le~mois|l['’]an)~(?:dernière?|prochaine?|passée?))`],
        'prepositions-lieu': [String.raw`(?:sur|sous|dans|devant|derrière|entre|chez|près~de|loin~de|à~côté~de|en~face~de|au-dessus~de|au-dessous~de|autour~de|au~milieu~de|au~bout~de)~(?:(?:le|la|les|un|une|des|du|mon|ma|mes|son|sa|ses|ce|cette|ces|notre|votre|leur)~|l['’])?\p{L}+`],
        'a-de-en': [{ src: String.raw`(?:en|au|aux|à)~\p{L}+`, capital: true }, String.raw`(?:en~(?:voiture|train|avion|bus|bateau|métro|taxi)|à~(?:pied|vélo|cheval|moto))`],
        'expressions-cause-but': [String.raw`(?:parce~que|parce~qu['’]|puisque|puisqu['’]|car|grâce~à|à~cause~d(?:e|u|es|['’])|faute~d(?:e|['’])|en~raison~d(?:e|u|es|['’])|étant~donné~que|vu~que|pour~que|pour~qu['’]|afin~que|afin~qu['’]|afin~d(?:e|['’])|de~peur~que|de~crainte~que|dans~le~but~d(?:e|['’]))`],
    },
    en: {
        'present-simple': [String.raw`(?:he|she|it)~(?:(?:always|usually|often|sometimes|never|rarely|seldom|also|still|just|really)~)?(?!(?:was|has)(?!\p{L}))\p{L}{2,}s`, String.raw`(?<!(?:so|neither|nor)~)(?:do|does|don['’]t|doesn['’]t)~(?:not~)?(?:I~|you~|he~|she~|it~|we~|they~)?(?!(?:I|you|he|she|it|we|they|not)(?!\p{L}))\p{L}+`],
        'present-continuous': [String.raw`(?:am|is|are|isn['’]t|aren['’]t|\p{L}+['’](?:m|re|s))~(?:not~)?(?!going~to)\p{L}{2,}ing`],
        'present-perfect': [String.raw`(?:have|has|\p{L}+['’]ve|haven['’]t|hasn['’]t)~(?:(?:not|never|already|just|ever|recently|always)~)?(?!been~\p{L}+ing){EPP}`],
        'present-perfect-continuous': [String.raw`(?:have|has|\p{L}+['’]ve|haven['’]t|hasn['’]t)~(?:not~)?been~\p{L}{2,}ing`],
        'past-simple': [String.raw`{ES}~(?:(?:just|always|never|also|then|finally|first|already|suddenly)~)?(?!(?:had|used)~(?:(?:already|just|never|not)~)?(?:to|been|{EPP})(?!\p{L}))(?!(?:was|were)~(?:not~)?\p{L}+ing(?!\p{L})){EPAST}`, String.raw`did(?:n['’]t|~not)~\p{L}+`, String.raw`did~{ES}~\p{L}+`],
        'past-continuous': [String.raw`(?:was|were|wasn['’]t|weren['’]t)~(?:not~)?\p{L}{2,}ing`],
        'past-perfect': [String.raw`(?:had|hadn['’]t)~(?:(?:not|never|already|just|ever)~)?(?!been~\p{L}+ing){EPP}`],
        'past-perfect-continuous': [String.raw`(?:had|hadn['’]t|\p{L}+['’]d)~(?:not~)?been~\p{L}{2,}ing`],
        'future-will': [String.raw`(?:will|won['’]t|\p{L}+['’]ll)~(?:(?:not|never|probably|definitely|also|always|soon)~)?\p{L}+`],
        'going-to': [String.raw`(?:am|is|are|was|were|\p{L}+['’](?:m|re|s))~(?:not~)?going~to~\p{L}+`, String.raw`gonna~\p{L}+`],
        'future-continuous-perfect': [String.raw`(?:will|won['’]t|\p{L}+['’]ll)~(?:not~)?(?:be~\p{L}{2,}ing|have~(?:been~\p{L}+ing|{EPP}))`],
        'used-to-would': [String.raw`(?<!(?:be|am|is|are|was|were|get|got|getting|been)~)(?:used|use)~to~(?!\p{L}+ing(?!\p{L}))\p{L}+`],
        'modal-verbs': [String.raw`(?:can|could|may|might|must|should|shall|would|ought~to|have~to|has~to|had~to|need~to|can['’]t|cannot|couldn['’]t|mustn['’]t|shouldn['’]t|wouldn['’]t|mightn['’]t)~(?:not~)?(?:\p{L}+ly~)?\p{L}+`],
        'conditional-zero-first': [String.raw`(?:if|unless)~(?:[\p{L}'’-]+[ ,]~?){1,10}?(?:will|won['’]t|\p{L}+['’]ll)~\p{L}+`, String.raw`(?:will|won['’]t|\p{L}+['’]ll)~\p{L}+(?:~[\p{L}'’-]+){0,5}~(?:if|unless)~\p{L}+`],
        'conditional-second': [String.raw`if~(?:[\p{L}'’-]+[ ,]~?){1,10}?(?:would|could|might)(?:n['’]t)?~(?:not~)?(?!have(?!\p{L}))\p{L}+`, String.raw`if~(?:I|he|she|it)~were`],
        'conditional-third': [String.raw`if~(?:[\p{L}'’-]+~){0,4}?had~(?:[\p{L}'’-]+[ ,]~?){1,10}?(?:would|could|might)(?:n['’]t)?~(?:not~)?have~\p{L}+`, String.raw`had~{ES}~(?:known|been|had|done|seen|\p{L}+ed)`],
        'wishes': [String.raw`(?:wish|wishes|wished|if~only)~{ES}~(?:were|was|had|could|would|did|knew|lived|\p{L}+ed)`],
        'subjunctive': [String.raw`(?:insist|suggest|recommend|demand|propose|request|require|essential|important|vital|necessary|crucial)(?:s|ed)?~that~(?:[\p{L}'’]+~){1,2}?(?:not~)?(?:be|have|go|do|\p{L}+)`, String.raw`if~(?:I|he|she|it)~were`],
        'infinitive-gerund': [String.raw`(?:enjoy|avoid|finish|mind|suggest|keep|stop|consider|admit|deny|practi[sc]e|miss|risk|imagine|quit|recommend|start|begin|began|like|love|hate|prefer|remember|forget|forgot|try|regret|want|need|decide|hope|plan|expect|agree|refuse|promise|learn|manage|offer|afford|seem|choose|chose|would~like)(?:s|ed|d|ing)?~(?:to~\p{L}+|\p{L}{2,}ing)`],
        'passive-voice': [String.raw`(?:am|is|are|was|were|be|been|being|isn['’]t|aren['’]t|wasn['’]t|weren['’]t)~(?:not~)?(?:\p{L}+ly~)?{EPP}(?:~by)?`],
        'causative': [String.raw`(?:have|has|had|having|get|gets|got|getting)~(?:my|your|his|her|its|our|their|the|a|an)~(?:\p{L}+~){0,2}?{EPP}`, String.raw`(?:make|makes|made|let|lets|have|has|had)~(?:me|you|him|her|it|us|them)~(?!(?:to|a|an|the)(?!\p{L}))\p{L}+`],
        'reported-speech': [String.raw`(?:said|says|told|tells|asked|asks|explained|replied|answered|claimed|admitted|promised|wondered|added|mentioned)~(?:(?:me|him|her|us|them)~)?(?:that|if|whether|what|where|when|why|how|who)`],
        'question-tags': [String.raw`(?<=,~?)(?:isn['’]t|aren['’]t|wasn['’]t|weren['’]t|don['’]t|doesn['’]t|didn['’]t|haven['’]t|hasn['’]t|hadn['’]t|won['’]t|wouldn['’]t|can['’]t|couldn['’]t|shouldn['’]t|mustn['’]t|is|are|was|were|do|does|did|have|has|had|will|would|can|could|should|shall)~(?:I|you|he|she|it|we|they|there)(?=~?\?)`],
        'phrasal-verbs': [String.raw`(?:get|give|go|come|look|take|put|turn|make|set|bring|run|break|pick|find|carry|fill|hold|keep|call|work|figure|show|wake|sit|stand|throw|cut|check|sort|grow|log|try|switch|hang|fall|let|shut|calm|cheer|clean|write|move|pass|point|got|gave|went|gone|came|took|made|brought|ran|broke|found|held|kept|threw|grew|fell|wrote|woke|sat|stood)(?:s|es|ed|ing|en|ten)?~(?:up|out|off|on|down|away|back|over|around|along|through|after|into)`],
        'articles-a-an': [String.raw`(?:a|an)~\p{L}+`],
        'article-the': [String.raw`the~\p{L}+`],
        'countable-uncountable': [String.raw`(?:much|many|a~few|a~little|few|little|fewer|less|a~lot~of|lots~of|a~piece~of|pieces~of|a~number~of|an~amount~of)~\p{L}+`],
        'quantifiers': [String.raw`(?:some|any|every|each|all|both|either|neither|several|enough|most|none~of|plenty~of|a~lot~of|lots~of|much|many|a~few|a~little)~\p{L}+`],
        'plurals': [String.raw`(?:two|three|four|five|six|seven|eight|nine|ten|\d+|these|those|many|several|both)~(?:\p{L}+s|people|children|men|women|feet|teeth|mice)`, String.raw`(?:men|women|children|feet|teeth|mice|people|geese|knives|wives|wolves|halves|shelves|crises|phenomena|cacti)`],
        'possessives': [String.raw`(?!(?:it|he|she|that|there|what|who|here|let|where|how|this)['’])\p{L}+['’]s~(?!(?:a|an|the|not|been|going|\p{L}+ing)(?!\p{L}))\p{L}+`, String.raw`\p{L}+s['’]~\p{L}+`, String.raw`(?:my|your|his|its|our|their)~\p{L}+`, String.raw`(?:mine|yours|hers|ours|theirs)`],
        'demonstratives': [String.raw`(?:this|these|those)~\p{L}+`, String.raw`that~(?!(?:I|you|he|she|it|we|they|is|was|the|a|an|there|this|these|those|my|your|his|her|our|their)(?!\p{L}))\p{L}+`],
        'comparatives': [String.raw`\p{L}{2,}er~than`, String.raw`(?:more|less)~\p{L}+~than`, String.raw`(?:better|worse|further|farther)~than`, String.raw`the~\p{L}+er,~the~\p{L}+er`],
        'superlatives': [String.raw`the~(?:\p{L}{2,}est|most~\p{L}+|least~\p{L}+|best|worst)`],
        'as-as-too-enough': [String.raw`(?:not~)?(?:as|so)~\p{L}+~as`, String.raw`too~\p{L}+(?:~to~\p{L}+)?`, String.raw`\p{L}+~enough(?:~to~\p{L}+)?`, String.raw`enough~\p{L}+`],
        'adverbs-manner': [String.raw`(?!(?:only|family|early|daily|likely|unlikely|friendly|lovely|lonely|ugly|silly|holy|July|reply|apply|supply|rely|belly|jelly|rally|ally|Italy|Emily|Lily|Sally|Billy|Molly|Kelly|monthly|weekly|yearly|costly|elderly|deadly|curly|lively|hourly|bully|fly|butterfly|assembly|anomaly|homily|Hungary)(?!\p{L}))\p{L}{3,}ly`, String.raw`(?<=\p{L}~)well(?=[ ,.!?;:])`],
        'adverbs-frequency': [String.raw`(?:always|usually|often|frequently|sometimes|occasionally|rarely|seldom|hardly~ever|never|generally|normally|regularly|constantly)`, String.raw`(?:every~(?:day|week|month|year|morning|evening|night|time)|once~a~(?:day|week|month|year)|twice~a~(?:day|week|month|year))`],
        'personal-pronouns': [String.raw`(?:I|me|you|he|him|she|her|it|we|us|they|them)`],
        'reflexive-pronouns': [String.raw`(?:myself|yourself|himself|herself|itself|ourselves|yourselves|themselves|oneself)`],
        'relative-pronouns': [String.raw`(?<=\p{L},?~)(?:who|whom|whose|which|where)(?![^.!\n]*\?)`],
        'defining-non-defining': [String.raw`(?<=,~)(?:who|which|whose|where|whom)~(?:[\p{L}'’-]+~?){1,6}`],
        'indefinite-pronouns': [String.raw`(?:some|any|no|every)(?:one|body|thing|where)`, String.raw`no~one`],
        'there-is-it': [String.raw`there~(?:is|are|was|were|isn['’]t|aren['’]t|wasn['’]t|weren['’]t|will~be|has~been|have~been)`, String.raw`there['’](?:s|re)`, String.raw`it~(?:is|was)~(?:[\p{L}'’]+~)?(?:to|that)`, String.raw`it['’]s~(?:[\p{L}'’]+~)?(?:to|that)`],
        'negatives': [String.raw`\p{L}+n['’]t`, String.raw`(?:not|never|nobody|nothing|nowhere|none|neither|nor|no~one)`],
        'questions': [String.raw`(?<=(?:^|[.!?"“]~?|\n))(?:do|does|did|is|are|was|were|have|has|had|can|could|will|would|should|shall|may|might|must|what|where|when|why|who|whom|whose|which|how)~(?:[\p{L}'’]+~){0,2}[\p{L}'’]+(?=[^.!?\n]*\?)`],
        'conjunctions': [String.raw`(?:and|but|or|so|because|although|though|even~though|while|whereas|unless|since|until|as~soon~as|so~that|in~case|as~long~as)`],
        'linking-words': [String.raw`(?:however|therefore|moreover|furthermore|nevertheless|nonetheless|consequently|in~addition|on~the~other~hand|as~a~result|for~example|for~instance|in~fact|in~contrast|besides|meanwhile|otherwise|thus|hence|firstly|secondly|finally|in~conclusion|instead)`],
        'cleft': [String.raw`it~(?:is|was)~(?:[\p{L}'’-]+~){1,5}?(?:who|that)`, String.raw`it['’]s~(?:[\p{L}'’-]+~){1,5}?(?:who|that)`, String.raw`(?<=(?:^|[.!?]~?|\n))what~(?:[\p{L}'’-]+~){1,5}?(?:is|was)(?![^.!\n]*\?)`],
        'inversion': [String.raw`(?:never|rarely|seldom|hardly|scarcely|little|not~only|no~sooner|only~then|only~when|under~no~circumstances|at~no~time)~(?:[\p{L}'’-]+~){0,2}?{EAUX}~{ES}`, String.raw`(?<=(?:^|[.!?]~?|\n))(?:had|were|should)~{ES}~\p{L}+(?![^.!\n]*\?)`],
        'participle-clauses': [String.raw`(?<=(?:^|[.!?]~?|\n))(?:having~)?\p{L}{2,}(?:ing|ed)~(?:[\p{L}'’-]+~?){1,6}(?=,)`],
        'so-neither': [String.raw`(?:so|neither|nor)~{EAUX}~{ES}`, String.raw`(?:me|I)~(?:too|neither|either)`, String.raw`{ES}~\p{L}+n['’]t~either`],
        'time-markers': [String.raw`(?:yesterday|today|tomorrow|now|already|yet|recently|lately|nowadays|at~the~moment|right~now|these~days|so~far|(?:last|next|this)~(?:week|month|year|night|morning|evening|weekend|time|summer|winter))`, String.raw`(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|a|an|several|many)~\p{L}+~ago`],
        'for-since-ago-during': [String.raw`for~(?:a|an|\d+|one|two|three|four|five|six|seven|eight|nine|ten|several|many|a~few|ages|years|months|weeks|days|hours|minutes|long)(?:~\p{L}+)?`, { src: String.raw`since~\p{L}+`, capital: true }, String.raw`since~(?:\d+|last~\p{L}+|yesterday|then|childhood|I|we|he|she|they)`, String.raw`during~(?:the~)?\p{L}+`, String.raw`(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|a|an|several|many)~\p{L}+~ago`],
        'prepositions-time': [String.raw`(?:at|on|in)~(?:(?:the~)?(?:morning|afternoon|evening|night|weekend|noon|midnight)|\d{1,2}(?::\d{2})?(?:~?(?:am|pm|o['’]clock))?|(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December)s?|\d{4}|spring|summer|autumn|fall|winter|Christmas|time)`],
        'prepositions-place': [String.raw`(?:in|on|at|under|over|above|below|behind|between|next~to|in~front~of|opposite|near|among|inside|outside|beside|across~from)~(?:the|a|an|my|your|his|her|our|their|this|that)~(?!(?:morning|afternoon|evening|night|weekend|moment|time|end|beginning)(?!\p{L}))\p{L}+`],
        'verb-preposition': [String.raw`(?:depend|rely|relie|listen|wait|look|think|talk|agree|apologi[sz]e|belong|believe|care|complain|consist|dream|insist|laugh|pay|paid|succeed|worry|worrie|ask|arrive|concentrate|focus)(?:s|ed|d|ing)?~(?:on|to|for|at|about|with|of|in|from)`, String.raw`(?:interested~in|afraid~of|good~at|bad~at|proud~of|tired~of|keen~on|responsible~for|fond~of|aware~of|famous~for|similar~to|different~from)`],
        'purpose-cause-result': [String.raw`(?:so~that|in~order~to|in~order~that|so~as~to|because~of|because|due~to|owing~to|thanks~to|as~a~result|therefore|that['’]s~why|which~is~why)`, String.raw`(?:so~\p{L}+|such~(?:a~|an~)?\p{L}+)~that`],
    },
};
let rulesLocalCompiled = null;
function rulesLocalPatterns(langCode, topicId) {
    if (!rulesLocalCompiled) {
        rulesLocalCompiled = {};
        const part = (m, k) => (k in RULES_LOCAL_PARTS ? RULES_LOCAL_PARTS[k] : m);
        const fill = src => src.replace(/\{([A-Z][A-Z0-9]+)\}/g, part).replace(/\{([A-Z][A-Z0-9]+)\}/g, part).replace(/~\?/g, '[ \\u00a0\\t]*').replace(/~/g, '[ \\u00a0\\t]+');
        for (const [lang, topics] of Object.entries(RULES_LOCAL_SRC)) {
            rulesLocalCompiled[lang] = {};
            // A match starts and ends on a word edge: no letter (or apostrophe glued to a letter) right before or after it.
            for (const [id, list] of Object.entries(topics)) rulesLocalCompiled[lang][id] = list.map(entry => {
                const src = typeof entry === 'string' ? entry : entry.src;
                const re = new RegExp(String.raw`(?<![\p{L}\p{M}\d'’-])(?:` + fill(src) + String.raw`)(?![\p{L}\p{M}\d])`, 'giu');
                re.capital = !!(entry && entry.capital);
                return re;
            });
        }
    }
    return (rulesLocalCompiled[langCode] && rulesLocalCompiled[langCode][topicId]) || null;
}
function rulesHasLocalSearch(langCode, topicId) { return !!rulesLocalPatterns(langCode, topicId); }
// The fragments one topic's patterns find in `text`, in text order, as an AI-shaped reply ({language, matches:[{text, occurrence}]})
// for normalizeRuleMatches — or null when the topic has no local patterns.
function rulesLocalReply(langCode, topicId, text, max = RULES_MAX_MATCHES) {
    const patterns = rulesLocalPatterns(langCode, topicId);
    if (!patterns) return null;
    const spans = [];
    for (const re of patterns) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(text)) && spans.length < max * 4) {
            if (!m[0]) { re.lastIndex++; continue; }
            // A `capital: true` pattern names a place or a date: its last word starts with a capital letter (the "i" flag can't say it).
            if (re.capital) { const last = m[0].split(/[ \u00a0\t]+/).pop(); if (!last || last[0] === last[0].toLowerCase()) continue; }
            spans.push([m.index, m.index + m[0].length]);
        }
    }
    spans.sort((a, b) => a[0] - b[0] || (b[1] - b[0]) - (a[1] - a[0]));
    const matches = [], taken = [];
    for (const [start, end] of spans) {
        if (taken.some(([a, b]) => start < b && end > a)) continue;
        const surface = text.slice(start, end);
        if (surface.length > RULES_MATCH_MAX_CHARS || /[\r\n]| {2}/.test(surface)) continue;
        const found = typeof resolveGrammarSurface === 'function' ? resolveGrammarSurface(text, surface) : null;
        const nth = found ? found.positions.indexOf(start) + 1 : 0;
        if (!nth) continue;
        taken.push([start, end]);
        matches.push({ text: surface, occurrence: nth, note: '', exception: false, exceptionNote: '' });
        if (matches.length >= max) break;
    }
    return { language: langCode, matches };
}
// The local search for one topic, through the same gate as an AI reply; null when the topic needs AI.
function localRuleSearch(langCode, topicId, text) {
    const reply = rulesLocalReply(langCode, topicId, text);
    if (!reply) return null;
    const result = normalizeRuleMatches(JSON.stringify(reply), langCode, text);
    result.local = true;
    return result;
}
// The local scan of a selection over every topic that has patterns (same shape as normalizeRuleScan).
function localRuleScan(langCode, text) {
    const found = new Map();
    for (const { topic } of rulesAllTopics(langCode)) {
        const reply = rulesLocalReply(langCode, topic.id, text, RULES_SCAN_MAX_PER_TOPIC);
        if (!reply || !reply.matches.length) continue;
        const r = normalizeRuleMatches(JSON.stringify(reply), langCode, text);
        if (r.ok && r.matches.length) found.set(topic.id, r);
    }
    return { ok: true, found, local: true };
}
