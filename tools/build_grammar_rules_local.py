# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Build js/grammar-rules-local.js: the Rules panel's simple search WITHOUT AI (owner 2026-12-14: «Потрібно зробити щоб пошук
правил працював без аі коли вичерпано ліміт»).

The patterns are written here in a short notation and written out as plain regex LITERALS, so the app builds no regex from
strings at run time. Run after changing a pattern:  python3 tools/build_grammar_rules_local.py  (then tools/version_app_shell.py).

Notation: `~` = one run of spaces (a space, a no-break space or a tab -- never a line break, a fragment never crosses lines),
`~?` = optional spaces, `{XX}` (two or more capitals) = a shared piece from PARTS. Every pattern is wrapped so a match starts and
ends on a word edge. An entry is a pattern, or (pattern, 'capital') when its last word must start with a capital letter (a place
or a month; the "i" flag can't say it). Compound tenses don't need a subject pronoun ("Marie a mangé" gives "a mangé").
Topics that need meaning (sequence of tenses, word order of adjectives, ...) have no entry: the panel says they need AI.
Every pattern has bounded or separator-delimited repetition (no nested open-ended quantifiers on the same characters), so a
long page can't make it backtrack for long; tests/grammar_rules_browser.py times all of them on a long page.
"""
import os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'js', 'grammar-rules-local.js')

PARTS = {
    'FS': r'''(?:(?:je|tu|il|elle|on|nous|vous|ils|elles)~|j['’])''',
    'FNE': r'''(?:ne~|n['’])?''',
    'FREFL': r'''(?:(?:me|te|se|nous|vous)~|[mts]['’])?''',
    'FNEG2': r'''(?:~(?:pas|plus|jamais|rien|point|guère))?''',
    'FPP': r'''(?:été|eu|fait|faite|faits|faites|dit|dite|dits|dites|mis|mise|mises|pris|prise|prises|vu|vue|vus|vues|su|pu|dû|bu|lu|cru|connu|connue|reçu|reçue|vécu|mort|morte|morts|né|née|nés|nées|venu|venue|venus|venues|offert|ouvert|ouverte|écrit|écrite|voulu|fallu|plu|assis|assise|couru|tenu|tenue|(?!(?:que|qui|lui|plus|jamais|ici|aussi|parmi|depuis|puis|mais|tous|nous|vous|sous|tu|du|vu)(?!\p{L}))\p{L}+(?:é|ée|és|ées|i|ie|is|ies|u|ue|us|ues|it|ite|its|ites|ert|erte|erts|ertes|int|inte|ints|intes))''',
    'FINF': r'''(?:(?:me~|te~|se~|nous~|vous~|le~|la~|les~|lui~|leur~|[mtsl]['’]|y~|en~)?\p{L}+(?:er|ir|re|oir))''',
    'FMOD': r'''(?:peux|peut|pouvons|pouvez|peuvent|pouvais|pouvait|pouvions|pouviez|pouvaient|pourrais|pourrait|pourrions|pourriez|pourraient|pourrai|pourra|veux|veut|voulons|voulez|veulent|voulais|voulait|voudrais|voudrait|voudrions|voudriez|voudraient|dois|doit|devons|devez|doivent|devais|devait|devrais|devrait|devrions|devriez|devraient|devra|sais|sait|savons|savez|savent|faut|fallait|faudra|faudrait)''',
    'ES': r'''(?:I|you|he|she|it|we|they)''',
    'EPP': r'''(?:been|done|gone|seen|taken|given|eaten|written|known|made|said|had|got|gotten|found|told|bought|brought|thought|come|become|run|begun|broken|spoken|chosen|forgotten|left|lost|met|read|put|sent|spent|won|sold|paid|kept|felt|heard|held|built|understood|taught|caught|fought|slept|stood|worn|driven|ridden|flown|grown|drawn|shown|thrown|fallen|sung|drunk|swum|hidden|bitten|woken|cut|hit|let|set|shut|hurt|cost|born|\p{L}{2,}ed)''',
    'EPAST': r'''(?:went|saw|took|came|made|said|got|gave|found|told|bought|brought|thought|wrote|ate|began|knew|had|was|were|did|left|felt|met|ran|sat|stood|spoke|broke|chose|drove|fell|flew|forgot|grew|heard|held|kept|lost|meant|paid|sent|slept|sold|spent|taught|understood|won|wore|caught|fought|built|drank|swam|sang|became|\p{L}{2,}ed)''',
    'EAUX': r'''(?:do|does|did|am|is|are|was|were|have|has|had|can|could|will|would|should|shall|may|might|must)''',
}

SRC = {
    'fr': {
        'present': [r'''{FS}{FNE}{FREFL}(?!(?:ne|y|en|le|la|les|lui|leur|pas|me|te|se|nous|vous|\p{L}['’]|\p{L}+(?:ais|ait|aient|ions|iez|rai|ras|rons|rez|ront))(?!\p{L}))\p{L}+(?!['’])'''],
        'passe-compose': [r'''(?:{FS})?{FNE}{FREFL}(?:ai|as|a|avons|avez|ont|suis|es|est|sommes|êtes|sont){FNEG2}~{FPP}'''],
        'imparfait': [r'''{FS}{FNE}{FREFL}(?!(?:vais|fais|fait|sais|sait|mais|tais|tait|plais|plait|nais|nait|connais|connait|parais|parait|lions)(?!\p{L}))(?:étais|était|étions|étiez|étaient|avais|avait|avions|aviez|avaient|\p{L}+(?<!r)(?:ais|ait|aient|ions|iez))'''],
        'plus-que-parfait': [r'''(?:{FS})?{FNE}{FREFL}(?:avais|avait|avions|aviez|avaient|étais|était|étions|étiez|étaient){FNEG2}~{FPP}'''],
        'passe-simple': [r'''(?:il|elle|on|ils|elles)~{FNE}{FREFL}(?:fut|furent|fit|firent|eut|eurent|vint|vinrent|tint|prit|prirent|mit|mirent|naquit|mourut|dut|put|sut|voulut|vit|virent|\p{L}+(?:èrent|irent|urent|âmes|âtes|îmes|îtes|ûmes|ûtes))'''],
        'futur-simple': [r'''{FS}{FNE}{FREFL}(?:serai|seras|sera|serons|serez|seront|aurai|auras|aura|aurons|aurez|auront|irai|iras|ira|irons|irez|iront|\p{L}+r(?:ai|as|a|ons|ez|ont))'''],
        'futur-anterieur': [r'''(?:{FS})?{FNE}{FREFL}(?:aurai|auras|aura|aurons|aurez|auront|serai|seras|sera|serons|serez|seront){FNEG2}~{FPP}'''],
        'futur-proche': [r'''{FS}{FNE}{FREFL}(?:vais|vas|va|allons|allez|vont|allais|allait|allaient){FNEG2}~{FINF}'''],
        'passe-recent': [r'''(?:viens|vient|venons|venez|viennent|venais|venait|venaient)~d(?:e~|['’]){FINF}'''],
        'en-train-de': [r'''en~train~d(?:e~|['’]){FINF}'''],
        'conditionnel-present': [r'''{FS}{FNE}{FREFL}\p{L}+r(?:ais|ait|ions|iez|aient)'''],
        'conditionnel-passe': [r'''(?:{FS})?{FNE}{FREFL}(?:aurais|aurait|aurions|auriez|auraient|serais|serait|serions|seriez|seraient){FNEG2}~{FPP}'''],
        'hypothese-si': [r'''(?:si~(?:(?:je|tu|il|elle|on|nous|vous|ils|elles)~|j['’])|s['’]ils?~){FNE}{FREFL}\p{L}+'''],
        'subjonctif-present': [r'''qu(?:e~|['’]){FS}{FNE}{FREFL}(?:sois|soit|soyons|soyez|soient|aie|aies|ait|ayons|ayez|aient|fasse|fasses|fassions|fassiez|fassent|puisse|puisses|puissions|puissiez|puissent|sache|saches|sachions|sachiez|sachent|aille|ailles|aillent|veuille|veuilles|veuillent|\p{L}+(?:e|es|ent|ions|iez))'''],
        'subjonctif-passe': [r'''qu(?:e~|['’]){FS}{FNE}{FREFL}(?:aie|aies|ait|ayons|ayez|aient|sois|soit|soyons|soyez|soient){FNEG2}~{FPP}'''],
        'imperatif': [r'''\p{L}+-(?:moi|toi|le|la|les|lui|leur|nous|vous|en|y)(?:-(?:le|la|les|lui|leur|en|y|moi|toi|nous|vous))?'''],
        'infinitif': [r'''(?:pour|sans|afin~de|avant~de|au~lieu~de)~(?:ne~pas~)?{FINF}''', r'''{FMOD}{FNEG2}~{FINF}'''],
        'participe-present-gerondif': [r'''en~(?:(?:me|te|se|nous|vous|le|la|les|lui|leur|y|en)~|[mtsl]['’])?\p{L}{2,}ant'''],
        'voix-passive': [r'''(?:a|ont|avait|avaient|aura|auront|aurait|auraient)~été~{FPP}''', r'''(?:suis|es|est|sommes|êtes|sont|étais|était|étaient|sera|seront|serait|seraient|être)~{FPP}~par'''],
        'verbes-pronominaux': [r'''(?:je~{FNE}(?:me~|m['’])|tu~{FNE}(?:te~|t['’])|(?:il|elle|on|ils|elles)~{FNE}(?:se~|s['’])|nous~{FNE}nous~|vous~{FNE}vous~)\p{L}+'''],
        'verbes-modaux': [r'''{FMOD}{FNEG2}~{FINF}'''],
        'discours-indirect': [r'''(?:dit|dis|disait|disent|a~dit|demande|demandé|demandait|répond|répondu|explique|expliqué|annonce|annoncé|raconte|raconté)~(?:que|qu['’]|si|s['’]il|ce~que|ce~qui|où|quand|comment|pourquoi)'''],
        'accord-participe-etre': [r'''(?:{FS})?{FNE}{FREFL}(?:suis|es|est|sommes|êtes|sont|étais|était|étions|étiez|étaient|serai|sera|seront){FNEG2}~(?!(?:plus|tous|nous|vous|sous|lui|qui|que|cette|toute|vite)(?!\p{L}))\p{L}+(?:ée|ées|és|ies|ie|ues|ue|us|ises|ise|tes|te)'''],
        'accord-participe-avoir': [r'''(?:l['’]|les~|la~|que~|qu['’])(?:ai|as|a|avons|avez|ont|avais|avait|avaient|aurai|aura){FNEG2}~\p{L}+(?:ée|ées|és|ies|ie|ues|ue|ises|ise|tes|te|tes)'''],
        'pluriel-noms': [r'''(?:les|des|ces|mes|tes|ses|nos|vos|leurs|plusieurs|quelques|deux|trois|quatre|cinq|dix)~\p{L}+(?:s|x)'''],
        'article-defini': [r'''(?<!(?:je|tu|il|elle|on|nous|vous|ils|elles|ne)~)(?:le|la|les)~(?!(?:plus|moins)(?!\p{L}))\p{L}+''', r'''(?<!(?:je|tu|il|elle|on|nous|vous|ils|elles|ne)~)l['’]\p{L}+'''],
        'article-indefini': [r'''(?:un|une)~\p{L}+'''],
        'article-partitif': [r'''(?:du|de~la|de~l['’])\p{L}*(?:~\p{L}+)?'''],
        'contractions': [r'''(?:au|aux|du)~\p{L}+'''],
        'possessifs': [r'''(?:mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|votre|vos|leurs)~\p{L}+''', r'''(?:le|la|les)~(?:mien|mienne|miens|miennes|tien|tienne|tiens|tiennes|sien|sienne|siens|siennes|nôtre|nôtres|vôtre|vôtres|leur|leurs)'''],
        'demonstratifs': [r'''(?:ce~(?!(?:que|qui|dont|sont|soit|serait|fut|ne)(?!\p{L}))|cet~|cette~|ces~)\p{L}+(?:-(?:ci|là))?''', r'''(?:celui|celle|ceux|celles)(?:-(?:ci|là))?''', r'''(?:ceci|cela)'''],
        'quantite': [r'''(?:beaucoup|peu|assez|trop|plus|moins|autant|tant|un~peu)~d(?:e~|['’])\p{L}+''', r'''(?:la~plupart~des|un~kilo~d(?:e|['’])|une~bouteille~d(?:e|['’])|un~verre~d(?:e|['’])|une~tasse~d(?:e|['’]))~?\p{L}+'''],
        'comparatif': [r'''(?:plus|moins|aussi|autant)~(?:d(?:e~|['’]))?\p{L}+~qu(?:e|['’])''', r'''(?:meilleur|meilleure|meilleurs|meilleures|mieux|pire|pires)~qu(?:e|['’])'''],
        'superlatif': [r'''(?:le|la|les)~(?:plus|moins)~\p{L}+''', r'''(?:le|la|les)~(?:meilleur|meilleure|meilleurs|meilleures|mieux|pire|pires)'''],
        'adverbes-ment': [r'''(?!(?:gouvernement|appartement|logement|département|événement|évènement|élément|monument|document|instrument|argument|mouvement|changement|sentiment|médicament|comportement|enseignement|développement|traitement|bâtiment|aliment|ciment|régiment|compliment|supplément|segment|fragment|jument|serment|tourment|paiement|renseignement|commencement|établissement|rassemblement|équipement|environnement|vêtement|jugement|rendement|testament|parlement|règlement|moment|commandement|divertissement|investissement|engagement|événements|éléments)(?!\p{L}))\p{L}{2,}(?:amment|emment|ément|ement|iment|ument|ûment)'''],
        'pronoms-sujets': [r'''(?:je|j['’]|tu|il|elle|on|ils|elles)(?=~|\p{L})'''],
        'pronoms-cod': [r'''(?:je|tu|il|elle|on|nous|vous|ils|elles)~{FNE}(?:le~|la~|les~|l['’])\p{L}+'''],
        'pronoms-coi': [r'''(?:je|tu|il|elle|on|nous|vous|ils|elles)~{FNE}(?:lui|leur)~\p{L}+'''],
        'pronoms-y-en': [r'''(?:(?:je|tu|il|elle|on|nous|vous|ils|elles)~(?:ne~)?|j['’]|n['’])(?:y|en)~\p{L}+''', r'''(?:j|n)['’](?:y|en)~?\p{L}*'''],
        'pronoms-relatifs': [r'''(?<=\p{L}~)(?:qui|dont|lequel|laquelle|lesquels|lesquelles|auquel|auxquels|auxquelles|duquel|desquels|desquelles)''', r'''(?<=\p{L}~)où(?=~)'''],
        'pronoms-toniques': [r'''(?:avec|pour|chez|sans|à|de|par|sur|devant|derrière|entre|vers|contre|que|c['’]est|et)~(?:moi|toi|lui|elle|nous|vous|eux|elles)(?:-mêmes?)?'''],
        'double-pronoms': [r'''(?:me|te|se|nous|vous)~(?:(?:le|la|les)~|l['’])\p{L}+''', r'''(?:le|la|les)~(?:lui|leur)''', r'''(?:m|t|s|l)['’]en|(?:lui|leur|nous|vous)~en''', r'''(?:le|la|les)~y|l['’]y'''],
        'pronoms-interrogatifs': [r'''(?:qu['’]est-ce~qu(?:e|i|['’])|qui~est-ce~qu(?:e|i|['’])|lequel|laquelle|lesquels|lesquelles|quoi|qui|(?<!est-ce~)que)(?=[^.!?\n]*\?)'''],
        'negation': [r'''(?:ne~|n['’])(?:[\p{L}'’-]+~){0,3}?(?:pas|plus|jamais|rien|personne|aucun|aucune|guère|point|nulle~part|ni)'''],
        'ne-que-restriction': [r'''(?:ne~|n['’])(?:[\p{L}'’-]+~){0,3}?qu(?:e|['’])'''],
        'interrogation': [r'''est-ce~qu(?:e|['’])''', r'''\p{L}+-(?:t-)?(?:je|tu|il|elle|on|nous|vous|ils|elles)(?=[^.!\n]*\?)'''],
        'mise-en-relief': [r'''c['’]est~(?:[\p{L}'’-]+~){1,5}?qu(?:i|e|['’])''', r'''ce~qu(?:i|e|['’])(?:[\p{L}'’-]+~?){1,6}?,~c['’]est'''],
        'conjonctions-subordination': [r'''(?:parce~que|parce~qu['’]|puisque|puisqu['’]|lorsque|lorsqu['’]|quand|bien~que|bien~qu['’]|quoique|pour~que|pour~qu['’]|afin~que|afin~qu['’]|avant~que|avant~qu['’]|après~que|jusqu['’]à~ce~que|pendant~que|tandis~que|alors~que|dès~que|si~bien~que|de~sorte~que|à~condition~que|sans~que)'''],
        'connecteurs-logiques': [r'''(?:d['’]abord|ensuite|puis|enfin|cependant|pourtant|néanmoins|toutefois|donc|ainsi|par~conséquent|en~effet|en~revanche|par~contre|de~plus|en~outre|d['’]ailleurs|finalement|bref|en~fait|au~contraire|c['’]est~pourquoi|premièrement|deuxièmement)'''],
        'proposition-relative': [r'''(?<=\p{L}~)(?:qui|dont|où|lequel|laquelle|lesquels|lesquelles)~(?:[\p{L}'’-]+~){0,3}[\p{L}'’-]+'''],
        'depuis-il-y-a-pendant': [r'''(?:depuis|pendant|il~y~a|ça~fait|cela~fait)~(?:\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quinze|vingt|trente|cent|quelques|plusieurs|longtemps|toujours|des)(?:~\p{L}+)?''', r'''depuis~(?:le|la|les|l['’]|ce|cette|mon|ma|son|sa)~?\p{L}+'''],
        'marqueurs-temps': [r'''(?:hier|aujourd['’]hui|demain|maintenant|avant-hier|après-demain|autrefois|bientôt|déjà|souvent|parfois|toujours|tout~à~l['’]heure|tout~de~suite|ce~matin|ce~soir|cette~semaine|(?:la~semaine|l['’]année|le~mois|l['’]an)~(?:dernière?|prochaine?|passée?))'''],
        'prepositions-lieu': [r'''(?:sur|sous|dans|devant|derrière|entre|chez|près~de|loin~de|à~côté~de|en~face~de|au-dessus~de|au-dessous~de|autour~de|au~milieu~de|au~bout~de)~(?:(?:le|la|les|un|une|des|du|mon|ma|mes|son|sa|ses|ce|cette|ces|notre|votre|leur)~|l['’])?\p{L}+'''],
        'a-de-en': [(r'''(?:en|au|aux|à)~\p{L}+''', 'capital'), r'''(?:en~(?:voiture|train|avion|bus|bateau|métro|taxi)|à~(?:pied|vélo|cheval|moto))'''],
        'expressions-cause-but': [r'''(?:parce~que|parce~qu['’]|puisque|puisqu['’]|car|grâce~à|à~cause~d(?:e|u|es|['’])|faute~d(?:e|['’])|en~raison~d(?:e|u|es|['’])|étant~donné~que|vu~que|pour~que|pour~qu['’]|afin~que|afin~qu['’]|afin~d(?:e|['’])|de~peur~que|de~crainte~que|dans~le~but~d(?:e|['’]))'''],
    },
    'en': {
        'present-simple': [r'''(?:he|she|it)~(?:(?:always|usually|often|sometimes|never|rarely|seldom|also|still|just|really)~)?(?!(?:was|has)(?!\p{L}))\p{L}{2,}s''', r'''(?<!(?:so|neither|nor)~)(?:do|does|don['’]t|doesn['’]t)~(?:not~)?(?:I~|you~|he~|she~|it~|we~|they~)?(?!(?:I|you|he|she|it|we|they|not)(?!\p{L}))\p{L}+'''],
        'present-continuous': [r'''(?:am|is|are|isn['’]t|aren['’]t|\p{L}+['’](?:m|re|s))~(?:not~)?(?!going~to)\p{L}{2,}ing'''],
        'present-perfect': [r'''(?:have|has|\p{L}+['’]ve|haven['’]t|hasn['’]t)~(?:(?:not|never|already|just|ever|recently|always)~)?(?!been~\p{L}+ing){EPP}'''],
        'present-perfect-continuous': [r'''(?:have|has|\p{L}+['’]ve|haven['’]t|hasn['’]t)~(?:not~)?been~\p{L}{2,}ing'''],
        'past-simple': [r'''{ES}~(?:(?:just|always|never|also|then|finally|first|already|suddenly)~)?(?!(?:had|used)~(?:(?:already|just|never|not)~)?(?:to|been|{EPP})(?!\p{L}))(?!(?:was|were)~(?:not~)?\p{L}+ing(?!\p{L})){EPAST}''', r'''did(?:n['’]t|~not)~\p{L}+''', r'''did~{ES}~\p{L}+'''],
        'past-continuous': [r'''(?:was|were|wasn['’]t|weren['’]t)~(?:not~)?\p{L}{2,}ing'''],
        'past-perfect': [r'''(?:had|hadn['’]t)~(?:(?:not|never|already|just|ever)~)?(?!been~\p{L}+ing){EPP}'''],
        'past-perfect-continuous': [r'''(?:had|hadn['’]t|\p{L}+['’]d)~(?:not~)?been~\p{L}{2,}ing'''],
        'future-will': [r'''(?:will|won['’]t|\p{L}+['’]ll)~(?:(?:not|never|probably|definitely|also|always|soon)~)?\p{L}+'''],
        'going-to': [r'''(?:am|is|are|was|were|\p{L}+['’](?:m|re|s))~(?:not~)?going~to~\p{L}+''', r'''gonna~\p{L}+'''],
        'future-continuous-perfect': [r'''(?:will|won['’]t|\p{L}+['’]ll)~(?:not~)?(?:be~\p{L}{2,}ing|have~(?:been~\p{L}+ing|{EPP}))'''],
        'used-to-would': [r'''(?<!(?:be|am|is|are|was|were|get|got|getting|been)~)(?:used|use)~to~(?!\p{L}+ing(?!\p{L}))\p{L}+'''],
        'modal-verbs': [r'''(?:can|could|may|might|must|should|shall|would|ought~to|have~to|has~to|had~to|need~to|can['’]t|cannot|couldn['’]t|mustn['’]t|shouldn['’]t|wouldn['’]t|mightn['’]t)~(?:not~)?(?:\p{L}+ly~)?\p{L}+'''],
        'conditional-zero-first': [r'''(?:if|unless)~(?:[\p{L}'’-]+[ ,]~?){1,10}?(?:will|won['’]t|\p{L}+['’]ll)~\p{L}+''', r'''(?:will|won['’]t|\p{L}+['’]ll)~\p{L}+(?:~[\p{L}'’-]+){0,5}~(?:if|unless)~\p{L}+'''],
        'conditional-second': [r'''if~(?:[\p{L}'’-]+[ ,]~?){1,10}?(?:would|could|might)(?:n['’]t)?~(?:not~)?(?!have(?!\p{L}))\p{L}+''', r'''if~(?:I|he|she|it)~were'''],
        'conditional-third': [r'''if~(?:[\p{L}'’-]+~){0,4}?had~(?:[\p{L}'’-]+[ ,]~?){1,10}?(?:would|could|might)(?:n['’]t)?~(?:not~)?have~\p{L}+''', r'''had~{ES}~(?:known|been|had|done|seen|\p{L}+ed)'''],
        'wishes': [r'''(?:wish|wishes|wished|if~only)~{ES}~(?:were|was|had|could|would|did|knew|lived|\p{L}+ed)'''],
        'subjunctive': [r'''(?:insist|suggest|recommend|demand|propose|request|require|essential|important|vital|necessary|crucial)(?:s|ed)?~that~(?:[\p{L}'’]+~){1,2}?(?:not~)?(?:be|have|go|do|\p{L}+)''', r'''if~(?:I|he|she|it)~were'''],
        'infinitive-gerund': [r'''(?:enjoy|avoid|finish|mind|suggest|keep|stop|consider|admit|deny|practi[sc]e|miss|risk|imagine|quit|recommend|start|begin|began|like|love|hate|prefer|remember|forget|forgot|try|regret|want|need|decide|hope|plan|expect|agree|refuse|promise|learn|manage|offer|afford|seem|choose|chose|would~like)(?:s|ed|d|ing)?~(?:to~\p{L}+|\p{L}{2,}ing)'''],
        'passive-voice': [r'''(?:am|is|are|was|were|be|been|being|isn['’]t|aren['’]t|wasn['’]t|weren['’]t)~(?:not~)?(?:\p{L}+ly~)?{EPP}(?:~by)?'''],
        'causative': [r'''(?:have|has|had|having|get|gets|got|getting)~(?:my|your|his|her|its|our|their|the|a|an)~(?:\p{L}+~){0,2}?{EPP}''', r'''(?:make|makes|made|let|lets|have|has|had)~(?:me|you|him|her|it|us|them)~(?!(?:to|a|an|the)(?!\p{L}))\p{L}+'''],
        'reported-speech': [r'''(?:said|says|told|tells|asked|asks|explained|replied|answered|claimed|admitted|promised|wondered|added|mentioned)~(?:(?:me|him|her|us|them)~)?(?:that|if|whether|what|where|when|why|how|who)'''],
        'question-tags': [r'''(?<=,~?)(?:isn['’]t|aren['’]t|wasn['’]t|weren['’]t|don['’]t|doesn['’]t|didn['’]t|haven['’]t|hasn['’]t|hadn['’]t|won['’]t|wouldn['’]t|can['’]t|couldn['’]t|shouldn['’]t|mustn['’]t|is|are|was|were|do|does|did|have|has|had|will|would|can|could|should|shall)~(?:I|you|he|she|it|we|they|there)(?=~?\?)'''],
        'phrasal-verbs': [r'''(?:get|give|go|come|look|take|put|turn|make|set|bring|run|break|pick|find|carry|fill|hold|keep|call|work|figure|show|wake|sit|stand|throw|cut|check|sort|grow|log|try|switch|hang|fall|let|shut|calm|cheer|clean|write|move|pass|point|got|gave|went|gone|came|took|made|brought|ran|broke|found|held|kept|threw|grew|fell|wrote|woke|sat|stood)(?:s|es|ed|ing|en|ten)?~(?:up|out|off|on|down|away|back|over|around|along|through|after|into)'''],
        'articles-a-an': [r'''(?:a|an)~\p{L}+'''],
        'article-the': [r'''the~\p{L}+'''],
        'countable-uncountable': [r'''(?:much|many|a~few|a~little|few|little|fewer|less|a~lot~of|lots~of|a~piece~of|pieces~of|a~number~of|an~amount~of)~\p{L}+'''],
        'quantifiers': [r'''(?:some|any|every|each|all|both|either|neither|several|enough|most|none~of|plenty~of|a~lot~of|lots~of|much|many|a~few|a~little)~\p{L}+'''],
        'plurals': [r'''(?:two|three|four|five|six|seven|eight|nine|ten|\d+|these|those|many|several|both)~(?:\p{L}+s|people|children|men|women|feet|teeth|mice)''', r'''(?:men|women|children|feet|teeth|mice|people|geese|knives|wives|wolves|halves|shelves|crises|phenomena|cacti)'''],
        'possessives': [r'''(?!(?:it|he|she|that|there|what|who|here|let|where|how|this)['’])\p{L}+['’]s~(?!(?:a|an|the|not|been|going|\p{L}+ing)(?!\p{L}))\p{L}+''', r'''\p{L}+s['’]~\p{L}+''', r'''(?:my|your|his|its|our|their)~\p{L}+''', r'''(?:mine|yours|hers|ours|theirs)'''],
        'demonstratives': [r'''(?:this|these|those)~\p{L}+''', r'''that~(?!(?:I|you|he|she|it|we|they|is|was|the|a|an|there|this|these|those|my|your|his|her|our|their)(?!\p{L}))\p{L}+'''],
        'comparatives': [r'''\p{L}{2,}er~than''', r'''(?:more|less)~\p{L}+~than''', r'''(?:better|worse|further|farther)~than''', r'''the~\p{L}+er,~the~\p{L}+er'''],
        'superlatives': [r'''the~(?:\p{L}{2,}est|most~\p{L}+|least~\p{L}+|best|worst)'''],
        'as-as-too-enough': [r'''(?:not~)?(?:as|so)~\p{L}+~as''', r'''too~\p{L}+(?:~to~\p{L}+)?''', r'''\p{L}+~enough(?:~to~\p{L}+)?''', r'''enough~\p{L}+'''],
        'adverbs-manner': [r'''(?!(?:only|family|early|daily|likely|unlikely|friendly|lovely|lonely|ugly|silly|holy|July|reply|apply|supply|rely|belly|jelly|rally|ally|Italy|Emily|Lily|Sally|Billy|Molly|Kelly|monthly|weekly|yearly|costly|elderly|deadly|curly|lively|hourly|bully|fly|butterfly|assembly|anomaly|homily|Hungary)(?!\p{L}))\p{L}{3,}ly''', r'''(?<=\p{L}~)well(?=[ ,.!?;:])'''],
        'adverbs-frequency': [r'''(?:always|usually|often|frequently|sometimes|occasionally|rarely|seldom|hardly~ever|never|generally|normally|regularly|constantly)''', r'''(?:every~(?:day|week|month|year|morning|evening|night|time)|once~a~(?:day|week|month|year)|twice~a~(?:day|week|month|year))'''],
        'personal-pronouns': [r'''(?:I|me|you|he|him|she|her|it|we|us|they|them)'''],
        'reflexive-pronouns': [r'''(?:myself|yourself|himself|herself|itself|ourselves|yourselves|themselves|oneself)'''],
        'relative-pronouns': [r'''(?<=\p{L},?~)(?:who|whom|whose|which|where)(?![^.!\n]*\?)'''],
        'defining-non-defining': [r'''(?<=,~)(?:who|which|whose|where|whom)~(?:[\p{L}'’-]+~?){1,6}'''],
        'indefinite-pronouns': [r'''(?:some|any|no|every)(?:one|body|thing|where)''', r'''no~one'''],
        'there-is-it': [r'''there~(?:is|are|was|were|isn['’]t|aren['’]t|wasn['’]t|weren['’]t|will~be|has~been|have~been)''', r'''there['’](?:s|re)''', r'''it~(?:is|was)~(?:[\p{L}'’]+~)?(?:to|that)''', r'''it['’]s~(?:[\p{L}'’]+~)?(?:to|that)'''],
        'negatives': [r'''\p{L}+n['’]t''', r'''(?:not|never|nobody|nothing|nowhere|none|neither|nor|no~one)'''],
        'questions': [r'''(?<=(?:^|[.!?"“]~?|\n))(?:do|does|did|is|are|was|were|have|has|had|can|could|will|would|should|shall|may|might|must|what|where|when|why|who|whom|whose|which|how)~(?:[\p{L}'’]+~){0,2}[\p{L}'’]+(?=[^.!?\n]*\?)'''],
        'conjunctions': [r'''(?:and|but|or|so|because|although|though|even~though|while|whereas|unless|since|until|as~soon~as|so~that|in~case|as~long~as)'''],
        'linking-words': [r'''(?:however|therefore|moreover|furthermore|nevertheless|nonetheless|consequently|in~addition|on~the~other~hand|as~a~result|for~example|for~instance|in~fact|in~contrast|besides|meanwhile|otherwise|thus|hence|firstly|secondly|finally|in~conclusion|instead)'''],
        'cleft': [r'''it~(?:is|was)~(?:[\p{L}'’-]+~){1,5}?(?:who|that)''', r'''it['’]s~(?:[\p{L}'’-]+~){1,5}?(?:who|that)''', r'''(?<=(?:^|[.!?]~?|\n))what~(?:[\p{L}'’-]+~){1,5}?(?:is|was)(?![^.!\n]*\?)'''],
        'inversion': [r'''(?:never|rarely|seldom|hardly|scarcely|little|not~only|no~sooner|only~then|only~when|under~no~circumstances|at~no~time)~(?:[\p{L}'’-]+~){0,2}?{EAUX}~{ES}''', r'''(?<=(?:^|[.!?]~?|\n))(?:had|were|should)~{ES}~\p{L}+(?![^.!\n]*\?)'''],
        'participle-clauses': [r'''(?<=(?:^|[.!?]~?|\n))(?:having~)?\p{L}{2,}(?:ing|ed)~(?:[\p{L}'’-]+~?){1,6}(?=,)'''],
        'so-neither': [r'''(?:so|neither|nor)~{EAUX}~{ES}''', r'''(?:me|I)~(?:too|neither|either)''', r'''{ES}~\p{L}+n['’]t~either'''],
        'time-markers': [r'''(?:yesterday|today|tomorrow|now|already|yet|recently|lately|nowadays|at~the~moment|right~now|these~days|so~far|(?:last|next|this)~(?:week|month|year|night|morning|evening|weekend|time|summer|winter))''', r'''(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|a|an|several|many)~\p{L}+~ago'''],
        'for-since-ago-during': [r'''for~(?:a|an|\d+|one|two|three|four|five|six|seven|eight|nine|ten|several|many|a~few|ages|years|months|weeks|days|hours|minutes|long)(?:~\p{L}+)?''', (r'''since~\p{L}+''', 'capital'), r'''since~(?:\d+|last~\p{L}+|yesterday|then|childhood|I|we|he|she|they)''', r'''during~(?:the~)?\p{L}+''', r'''(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|a|an|several|many)~\p{L}+~ago'''],
        'prepositions-time': [r'''(?:at|on|in)~(?:(?:the~)?(?:morning|afternoon|evening|night|weekend|noon|midnight)|\d{1,2}(?::\d{2})?(?:~?(?:am|pm|o['’]clock))?|(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December)s?|\d{4}|spring|summer|autumn|fall|winter|Christmas|time)'''],
        'prepositions-place': [r'''(?:in|on|at|under|over|above|below|behind|between|next~to|in~front~of|opposite|near|among|inside|outside|beside|across~from)~(?:the|a|an|my|your|his|her|our|their|this|that)~(?!(?:morning|afternoon|evening|night|weekend|moment|time|end|beginning)(?!\p{L}))\p{L}+'''],
        'verb-preposition': [r'''(?:depend|rely|relie|listen|wait|look|think|talk|agree|apologi[sz]e|belong|believe|care|complain|consist|dream|insist|laugh|pay|paid|succeed|worry|worrie|ask|arrive|concentrate|focus)(?:s|ed|d|ing)?~(?:on|to|for|at|about|with|of|in|from)''', r'''(?:interested~in|afraid~of|good~at|bad~at|proud~of|tired~of|keen~on|responsible~for|fond~of|aware~of|famous~for|similar~to|different~from)'''],
        'purpose-cause-result': [r'''(?:so~that|in~order~to|in~order~that|so~as~to|because~of|because|due~to|owing~to|thanks~to|as~a~result|therefore|that['’]s~why|which~is~why)''', r'''(?:so~\p{L}+|such~(?:a~|an~)?\p{L}+)~that'''],
    },
}


def expand(src):
    part = lambda m: PARTS.get(m.group(1), m.group(0))
    for _ in range(2):   # a part may use another part
        src = re.sub(r'\{([A-Z][A-Z0-9]+)\}', part, src)
    src = src.replace('~?', '[ \\u00a0\\t]*').replace('~', '[ \\u00a0\\t]+')
    assert '/' not in src and '\n' not in src, src
    return r"(?<![\p{L}\p{M}\d'’-])(?:" + src + r")(?![\p{L}\p{M}\d])"


HEAD = """// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* GENERATED by tools/build_grammar_rules_local.py -- edit the patterns there, not here.
 * Rules panel: a simple search WITHOUT AI (owner 2026-12-14: «Потрібно зробити щоб пошук правил працював без аі коли вичерпано
 * ліміт»). When the AI request for «Знайти на сторінці» / «Пошук у виділеному» fails (the free AI limit, no answer) or there is no
 * AI, js/grammar-rules.js falls back to these patterns: each topic with a recognisable surface shape (auxiliary + participle, a
 * fixed set of words, typical endings) has regexes; topics that need meaning have none and the panel says the rule needs AI.
 * The result goes through the SAME gate as an AI reply (normalizeRuleMatches), so highlighting, the list and the overlap rules
 * are shared. It is a rough search: it may miss forms or catch look-alikes, and the panel says so.
 */
"""

TAIL = """function rulesLocalPatterns(langCode, topicId) {
    return (RULES_LOCAL_PATTERNS[langCode] && RULES_LOCAL_PATTERNS[langCode][topicId]) || null;
}
function rulesHasLocalSearch(langCode, topicId) { return !!rulesLocalPatterns(langCode, topicId); }
// The fragments one topic's patterns find in `text`, in text order, as an AI-shaped reply ({language, matches:[{text, occurrence}]})
// for normalizeRuleMatches -- or null when the topic has no local patterns.
function rulesLocalReply(langCode, topicId, text, max = RULES_MAX_MATCHES) {
    const patterns = rulesLocalPatterns(langCode, topicId);
    if (!patterns) return null;
    const spans = [];
    for (const entry of patterns) {
        const re = entry instanceof RegExp ? entry : entry.re;
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(text)) && spans.length < max * 4) {
            if (!m[0]) { re.lastIndex++; continue; }
            // A capital pattern names a place or a date: its last word starts with a capital letter (the "i" flag can't say it).
            if (entry.capital) { const last = m[0].split(/[ \\u00a0\\t]+/).pop(); if (!last || last[0] === last[0].toLowerCase()) continue; }
            spans.push([m.index, m.index + m[0].length]);
        }
    }
    spans.sort((a, b) => a[0] - b[0] || (b[1] - b[0]) - (a[1] - a[0]));
    const matches = [], taken = [];
    for (const [start, end] of spans) {
        if (taken.some(([a, b]) => start < b && end > a)) continue;
        const surface = text.slice(start, end);
        if (surface.length > RULES_MATCH_MAX_CHARS || /[\\r\\n]| {2}/.test(surface)) continue;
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
"""


def main():
    lines = [HEAD, 'const RULES_LOCAL_PATTERNS = {']
    for lang, topics in SRC.items():
        lines.append('    %s: {' % lang)
        for tid, entries in topics.items():
            items = []
            for e in entries:
                if isinstance(e, tuple): items.append('{ re: /%s/giu, capital: true }' % expand(e[0]))
                else: items.append('/%s/giu' % expand(e))
            lines.append("        '%s': [\n            %s,\n        ]," % (tid, ',\n            '.join(items)))
        lines.append('    },')
    lines.append('};')
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(lines) + '\n' + TAIL)


if __name__ == '__main__':
    main()
