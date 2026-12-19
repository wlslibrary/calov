"""Stand-off concept, argument and discourse proposals for Calov, Volume I.

The reading text is evidence. No rule changes it or infers an author's assent.
See docs/edition/semantics.md for scope, guard conditions and export semantics.
"""
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path
import re
from uuid import NAMESPACE_URL, uuid5

if __package__:
    from .volume_entities import _projection, _short
else:
    from volume_entities import _projection, _short

RUN = 'calov-v01-semantics-001'
METHOD = dict(id=RUN,agent='OpenAI Codex (GPT-6) and deterministic rules',
    method='Individually indexed headings, scoped Latin forms and local discourse signals')

# Local cross-references. Lines describe symmetrical navigation aids, not
# entailment, identity, Calov's own taxonomy, or an external ontology.
# A declared concept is instantiated only when it has passage evidence.
CONCEPTS = """
speculative-theology|Speculative theology|theology ai-practical-habit
affective-theology|Affective theology|speculative-theology ai-practical-habit
credenda-agenda|Things to be believed and things to be done|ai-object-of-theology articles-of-faith ai-practical-habit
canon-law|Canon law|infallibility
biblical-languages|Study of Hebrew and Greek|biblical-originals interpretation
religious-attributes|Attributes of Christian religion|christian-religion
creeds|Creeds and confessions|articles-of-faith confessional-subscription
ecumenical-creeds|Ecumenical creeds|creeds
apostolic-creed-scope|Authorship and scope of the Apostles’ Creed|ecumenical-creeds articles-of-faith
paganism|Pagan religion|religion idolatry
islam|Islam|religion
judaism|Judaism|religion messiah
arianism|Arianism|trinity divinity-of-christ
pelagianism|Pelagianism|free-will original-sin
papal-theology|Papal theology in Calov’s polemics|syncretism papal-teaching
zwingli-calvin|Zwinglian and Calvinist teaching in Calov’s polemics|sacraments predestination
socinianism|Socinianism|trinity satisfaction
arminianism|Arminianism|predestination free-will
anabaptism|Anabaptism|infant-baptism
weigelianism|Weigelianism|enthusiasm
atheism|Atheism|religion providence
epicureanism|Epicureanism|atheism providence
natural-religion|Natural religion|religion ai-natural-theology natural-light
unity-of-religion|Continuity of religion across the Testaments|christian-religion old-testament-use
religious-coercion|Coercion in matters of faith|religion faith
salvation-outside-church|Salvation outside the Christian faith|religion eternal-salvation word-of-god
saving-faith|Saving faith|faith ai-fiducia eternal-salvation
spiritual-fellowship|Spiritual fellowship|ai-mystical-communion church syncretism
confessional-names|Confessional names and boundaries|heresy spiritual-fellowship
instruments-revelation|Agents and instruments of revelation|revelation inspiration
purpose-revelation|Purpose of revelation|revelation eternal-salvation
forms-revelation|Kinds of revelation|revelation immediate-revelation
immediate-revelation|Immediate revelation|revelation word-of-god
false-revelation|Claims to false revelation|revelation enthusiasm
enthusiasm|Enthusiasm and claims to inner illumination|ai-external-word
divination|Divination and oracles|false-revelation
unwritten-word|Unwritten word of God|word-of-god tradition
tradition|Tradition|holy-scripture apostolic-tradition
apostolic-tradition|Apostolic tradition|holy-scripture patristic-consensus
post-apostolic-revelation|Post-apostolic revelations and visions|revelation immediate-revelation
natural-light|Light of nature|human-reason ai-natural-theology
human-reason|Human reason|philosophy ai-principle-of-theology
papal-teaching|Papal teaching authority|infallibility ecclesial-authority
ecclesial-authority|Authority of the church|church divine-authority
conciliar-decrees|Authority of conciliar decrees|ecclesial-authority patristic-consensus
patristic-consensus|Consensus of the Fathers|ecclesial-authority ai-calov-patristic
sibylline-oracles|Authority of the Sibylline oracles|divination divine-authority
scripture-authorship|Divine authorship and human writers of Scripture|inspiration holy-scripture
scripture-purpose|Purpose and audience of Scripture|holy-scripture conversion
scripture-form|Internal and external form of Scripture|scripture-sense holy-scripture
scripture-attributes|Attributes of Scripture|holy-scripture
scripture-authority|Authority of Scripture|divine-authority ecclesial-authority scripture-attributes
scripture-truth|Truthfulness of Scripture|scripture-authority scripture-attributes
scripture-sufficiency|Sufficiency and perfection of Scripture|holy-scripture scripture-attributes
scripture-interpreter|Scripture as its own interpreter|interpretation perspicuity
scripture-norm|Scripture as norm and judge in controversy|scripture-authority holy-scripture
scripture-efficacy|Efficacy of Scripture|word-of-god regeneration conversion
scripture-necessity|Necessity of written Scripture|word-of-god scripture-sufficiency
canon-integrity|Preservation and integrity of the canon|scriptural-canon textual-purity
textual-purity|Purity of the source texts|biblical-originals
biblical-originals|Original languages and texts of Scripture|scriptural-canon
authenticity|Authenticity and authority of biblical versions|biblical-originals vernacular-bible
apocrypha|Apocryphal books and additions|scriptural-canon
canonical-books|Canonical books|scriptural-canon apocrypha
verbal-inspiration|Inspiration of the very words of Scripture|inspiration scripture-authorship
self-attestation|Self-attestation of Scripture|scripture-authority scripture-truth
lay-reading|Reading Scripture by the laity|perspicuity vernacular-bible
vernacular-bible|Translation of Scripture into the vernacular|holy-scripture interpretation
illumination|Illumination by the Holy Spirit|holy-spirit interpretation
scripture-sense|Sense of Scripture|interpretation figurative-language
figurative-language|Figurative language and parables|interpretation
hebrew-vowels|Hebrew vowel points|biblical-originals textual-purity
hebrew-script|Hebrew script|biblical-originals
old-testament-use|Use of the Old Testament by Christians|scriptural-canon
pure-mixed|Pure and mixed articles of faith|articles-of-faith human-reason
fundamental-grades|Primary and secondary fundamental articles|fundamental-articles
faith-necessities|What must be believed for salvation|articles-of-faith knowledge-of-salvation fundamental-articles
divine-essence|Essence of God|trinity
person-of-christ|Person of Christ|divinity-of-christ incarnation ai-hypostatic-union
implicit-faith|Implicit faith|faith explicit-faith
explicit-faith|Explicit faith|faith
faith-knowledge|Faith and knowledge|faith human-reason
doctrinal-inference|Doctrinal inferences from Scripture|articles-of-faith word-of-god
faith-order|Antecedents, constituents and consequences of faith|articles-of-faith faith-necessities
necessity-good-works|Necessity of good works|good-works justification
satisfaction|Satisfaction of Christ|redemption forgiveness-of-sins
conversion|Conversion|repentance regeneration
infant-baptism|Infant baptism|baptism
law|Divine law|law-and-gospel gospel
decalogue|Decalogue|law
righteousness-faith|Righteousness of faith|justification faith
righteousness-works|Righteousness of works|justification good-works righteousness-faith
faith-foundation|Foundation of faith|fundamental-articles faith
divine-will|Will of God|predestination
eternal-damnation|Eternal condemnation|eternal-salvation
means-grace|Means of grace|word-of-god sacraments
priesthood|Priesthood|church
ministry|Ministry of the Word|church word-of-god
antichrist|Antichrist|papal-theology
bodily-presence|Bodily presence of Christ|real-presence lords-supper
synergism|Synergism|conversion free-will
atoning-blood|Blood of Christ|redemption lords-supper
"""
# Additional edges between authorities already present in the versioned edition.
ASSOCIATIONS = """
theology ai-object-of-theology ai-end-of-theology ai-genus-of-theology ai-principle-of-theology ai-attributes-of-theology
archetypal-theology ectypal-theology
ai-natural-theology ai-revealed-theology
ai-calov-oratio ai-calov-meditatio ai-calov-tentatio
ai-practical-habit ai-analytic-method ai-end-of-theology
justification forgiveness-of-sins sanctification
predestination election reprobation
eternal-salvation eternal-life knowledge-of-salvation
law-and-gospel gospel
sacraments baptism lords-supper
real-presence lords-supper transubstantiation
holy-scripture scriptural-canon inspiration perspicuity word-of-god
revelation inspiration word-of-god
articles-of-faith fundamental-articles
faith ai-fiducia
syncretism confessional-subscription ai-mystical-communion
heresy schism
"""

# Each row is a local reading of a particular heading. A question records what
# is disputed, never the answer. We key on source block ID since printed question
# numbers repeat and some are irregular. Fingerprints guard the interpretations.
SUBJECTS = """
b000009 b0ef4d9bd87a62cf rubric theology
b000010 6d8970b02f0559b6 rubric
p000001 8389e65b24a15f48 definition theology ai-practical-habit
x0054-08 15d3d7cee4744683 thesis ai-object-of-theology
x0056-06 cc67b3763dcf7722 thesis ai-cause-of-theology
x0057-06 e86f64ec8945642b thesis ai-end-of-theology
x0058-05 55b58130836f2871 classification ai-attributes-of-theology
x0060-04 705d3649ff89fff9 classification ai-catechetical-theology ai-acroamatic-theology
x0061-04 e2a1d72eff0b6db9 classification ai-acroamatic-theology
x0066-06 d250fad204d26090 rubric
x0067-03 488f3ffc1fa5d5e6 question ai-revealed-theology
x0070-03 224a5685f89a07f3 question ai-theological-etymology
x0071-05 61752656ab3f3236 question ai-paradise-theology
x0075-04 3208e9dc0642acd1 question ai-genus-of-theology
x0077-03 d78a3968cc2ff872 question ai-practical-habit speculative-theology
x0087-03 89a83ca672c5c328 question ai-genus-of-theology
x0091-04 8fef7644da3c96ad question ai-genus-of-theology
x0093-08 9c7f4d15ba00dfbb question speculative-theology ai-practical-habit
x0103-03 956f1adaa86759de question affective-theology speculative-theology ai-practical-habit
x0104-03 745eaa8e5dceed31 question ai-genus-of-theology
x0106-03 79ed511a2e91c4c0 question ai-object-of-theology
x0109-04 599c5e2f8dc20ac5 question ai-object-of-theology credenda-agenda
x0111-04 dd2ee4fb2de6b701 question ai-object-of-theology eternal-salvation
x0113-04 f622518eef087f09 question ai-end-of-theology ai-practical-habit
x0116-07 4ba1730e66cf47be question theology philosophy
x0124-04 a728c19bf08b855b question ai-calov-scholastic
x0131-04 02b5398e87b916b9 question canon-law infallibility
x0136-08 65f0db7fc7cee6ed question biblical-languages
x0140-03 5265cb4e6b0e26a0 rubric
x0140-04 e5b92f4f8efb32f1 rubric ai-object-of-theology religion
x0140-05 cf188bca697824e5 rubric
x0140-06 19e122b379d7e723 definition christian-religion
x0142-06 0e8575acc85dd797 classification religious-attributes
x0142-07 d11f8075b8bc59a2 thesis religious-attributes
x0143-05 ae726f45c1b9277e thesis religious-attributes
x0145-05 b6c46fbf9afcdd77 thesis religious-attributes
x0146-04 5d52c8b8f69a2d16 thesis religious-attributes christian-religion
x0148-04 4b0718e8ea90b374 thesis religious-attributes
x0148-07 14c2a19073e5c6ff thesis religious-attributes ai-calov-conscience
x0149-04 7bdeacb4c97a09d7 thesis religious-attributes
x0149-07 11e5f0e17ed09c33 classification creeds ecumenical-creeds
x0152-04 ffc0363fdc4241ae classification christian-religion
x0152-07 2656cd77a4b67120 classification paganism
x0154-04 8607f79915390353 definition islam
x0155-05 9833b2baa668e0e6 thesis judaism messiah
x0156-04 457233daba0ba8ab classification heresy atheism
x0159-05 373e12d4a963b72b rubric
x0159-06 4cf311703645f9e9 thesis arianism trinity
x0159-09 a46caecc90a10489 thesis pelagianism righteousness-works righteousness-faith
x0160-05 c0e2dbe6ee5dd82d rubric
x0160-06 bcb79df4d7af45f5 thesis papal-theology
x0162-03 f3f07eaf26b3c3ff thesis zwingli-calvin sacraments predestination
x0165-05 bc00bfe6e438a890 thesis socinianism trinity satisfaction
x0168-03 74c6cf33c0a719d9 thesis arminianism
x0169-04 5f88cbc71018beed thesis anabaptism infant-baptism
x0170-03 3b84532292910b59 thesis weigelianism enthusiasm
x0170-05 74955198b3090601 thesis schism
x0171-03 62ff976a1e76cfdf classification atheism
x0171-04 556b2df3be095351 thesis atheism
x0172-04 fae8efb3a050e818 classification atheism
x0173-04 bca66e9ec9cb5dde definition epicureanism
x0174-04 5a04987951c9be0b rubric religion
x0174-05 c654369af087de6e question religion
x0177-04 431790f68aa97c8a question natural-religion
x0178-04 de77ddcd91758abc question paganism
x0186-05 531fced9d620f793 question islam
x0190-03 50833633e02e4735 question judaism
x0201-05 b8c65b09dcddc0d7 question christian-religion
x0209-04 53a318a475753abc question unity-of-religion
x0220-04 105c21d6db44d2d4 question religious-coercion
x0226-04 da21fbaf0bc184fd question salvation-outside-church
x0238-04 75535549712d453e question islam judaism idolatry
x0248-04 c1e0bfdee5460f84 question socinianism christian-religion
x0252-04 d853b1864ab3ccf8 question saving-faith faith-necessities
x0254-04 fc719803747ef902 question spiritual-fellowship
x0264-04 9dd4e3ec0da3c166 question spiritual-fellowship heresy
x0278-07 e4b0cc8ff19bf19a question ai-mystical-communion heresy
x0284-07 c322a3dd1aa26861 question apostolic-creed-scope articles-of-faith
x0292-06 19812bb927fbc8b3 question apostolic-creed-scope
x0300-03 a65f2ab2e540a3a8 question ecumenical-creeds
x0302-07 e330bc70f258ea7a question heresy
x0305-05 73793c4463e7fa2a question confessional-names
x0308-06 2f6a41561237c350 question confessional-subscription
x0317-03 24a8bc863ac3e02a rubric revelation
x0317-04 cf188bca697824e5 rubric
x0317-05 be45e48eba866c1c thesis ai-principle-of-theology revelation
x0319-05 5bba3fca6eb91731 definition revelation
x0321-06 9e4f5438985049d5 distinction instruments-revelation immediate-revelation
x0322-05 d2f6cccf4d5e788f thesis instruments-revelation
x0326-04 95ebc6890112ec85 thesis instruments-revelation immediate-revelation
x0327-05 4d53225e9f035ec7 distinction purpose-revelation eternal-salvation
x0328-04 456e3f6f074d2163 classification forms-revelation
x0329-05 1b31fc23f85051aa thesis revelation inspiration
x0330-04 c033c76da13041ef classification revelation
x0332-07 152220c69b4698f6 classification forms-revelation
x0332-08 b6d27f35ed3e5d84 distinction forms-revelation
x0335-05 b9cfd4cb78167001 distinction immediate-revelation
x0341-05 13a894d281b06ca5 distinction forms-revelation
x0341-08 918bd115fc4830c6 distinction forms-revelation
x0342-04 d221e7f78c7874f9 classification false-revelation
x0343-05 bc7b3a1087509e8c classification false-revelation
x0343-08 047cbd9e6aa6e65e classification divination
x0351-04 fa4341602eee3753 application revelation
x0352-04 d4502fc03f935eef rubric revelation
x0352-05 e97c427d5ff4e537 question unwritten-word tradition
x0374-04 80952b3a7c47c8c5 question apostolic-tradition holy-scripture
x0390-03 3d9b283683f9e2e7 question post-apostolic-revelation
x0396-03 b2742fcda37ac7df question post-apostolic-revelation
x0402-04 6cc2dc7775f5fd52 question natural-light immediate-revelation
x0407-03 0f9e25a8f43a6dc9 question human-reason ai-principle-of-theology
x0425-04 b5f139d19b454581 question papal-teaching infallibility
x0457-04 ca7f63f9c5eb4ead question ecclesial-authority conciliar-decrees patristic-consensus
x0469-04 a0cc6f9e75098c70 question ecclesial-authority patristic-consensus
x0489-03 94e1a52ab4225862 question sibylline-oracles
x0497-03 ae2f413ed74b5c40 rubric holy-scripture
x0497-04 cf188bca697824e5 rubric
x0497-05 19bd82665723c803 definition holy-scripture inspiration word-of-god
x0501-04 85ec01146f7031ec thesis scripture-authorship
x0503-05 09524e9223ad9629 distinction scripture-purpose conversion sanctification
x0503-08 7f3d82bc5f650ff6 distinction scripture-form
x0503-09 c52afa24c59d7b1c definition scripture-form scripture-sense
x0504-04 1bc043df6e245a81 definition scripture-form biblical-originals
x0505-06 710c0badf6a5011d thesis holy-scripture law-and-gospel
x0506-04 c2841d5c60fc001a thesis scripture-purpose
x0507-07 12aef4aecde05837 classification scripture-attributes
x0507-08 4693508116c7bad6 thesis scripture-authority
x0511-06 713c58bea883014d thesis scripture-truth
x0514-04 8e43d1b7ce0ad28e thesis scripture-sufficiency
x0516-04 cbee93cea9d9cf8f thesis perspicuity
x0518-05 9aa16f8486332c73 thesis scripture-interpreter
x0523-05 304bb2290c488493 thesis scripture-norm
x0527-05 f603b236d1d122d0 thesis scripture-efficacy
x0529-05 d969a29a9760890c classification scripture-attributes
x0529-06 1f7930d5da00ea32 thesis scripture-necessity
x0531-05 201347b6347ce7a1 thesis canon-integrity
x0534-04 08d0b3f895765242 thesis textual-purity biblical-originals
x0534-07 e6c35de62f812934 thesis authenticity biblical-originals
x0540-04 c633b6e46733187a classification scriptural-canon canonical-books apocrypha
x0541-07 8f0896e16f999e4f definition canonical-books
x0545-05 ae283bca3cc06e96 classification canonical-books
x0556-05 38a58508a97d9527 definition canonical-books
x0558-03 45573fe645adb59a classification canonical-books
x0563-05 2cfb0e7bb13738a6 definition apocrypha
x0566-04 2db99b7cb2fd7245 application holy-scripture
x0577-04 e20076d46b56550d rubric
x0577-05 f0bba77bcb358ad6 rubric holy-scripture
x0577-06 0c8928818d95cfd9 question holy-scripture word-of-god
x0583-04 695c762a6d8e9d64 rubric scripture-authorship
x0583-05 63665267b3e050a1 question scripture-necessity
x0591-04 d7ab48771e42daba question scripture-authorship
x0598-04 3666f70b4b1f62af rubric holy-scripture
x0598-05 322474d2192ea536 question inspiration scripture-authorship
x0610-04 ee703f4d91959518 question verbal-inspiration
x0627-04 0c2737f02ebb5e76 rubric scripture-authority
x0627-05 f6d02eaa22a4efdb question scripture-authority infallibility
x0629-07 c26d7256e7f5ea75 question scripture-authority ecclesial-authority
x0645-06 4e4861270f928477 rubric scripture-truth
x0645-07 ad7fc79fff19c1f0 question self-attestation ecclesial-authority
x0653-04 18ab3ccd929f81b7 question self-attestation
x0655-04 0aa7d0b79d2cd3b2 question scripture-truth
x0658-02 3776d824ebe1999c rubric scripture-sufficiency
x0658-04 a8ceb4da79efda3f question scripture-sufficiency
x0679-05 187072d8240ebb21 rubric perspicuity
x0679-06 1649713d276159c1 question perspicuity
x0692-04 898ff842978a2ab7 question lay-reading
x0699-03 fdd461944485b795 question vernacular-bible
x0702-04 34a3a709ed4caf28 question scripture-sufficiency
x0705-06 b15b79b2115340f8 question illumination
x0708-07 dc57c2c6b46e168d question perspicuity
x0711-05 0bc769172e4edbe5 rubric interpretation
x0711-06 9e470c0b5855b427 question scripture-sense
x0718-06 929cf0c7de19e486 question figurative-language
x0720-05 4ce521a63739cb36 question interpretation scripture-sense
x0722-08 cf8c15edfaea1d19 question scripture-sense
x0726-05 6fdd8a686c9bfc50 question human-reason interpretation
x0730-03 9339154990d4e4c6 rubric scripture-norm
x0730-04 aff06c1bf61ac395 question scripture-norm
x0732-07 43a2451cf3eecdbd question scripture-norm
x0741-04 5acd225eae7d704e rubric scripture-efficacy
x0741-05 99998355ec703939 question scripture-efficacy regeneration conversion
x0767-04 10601ba5153750ae rubric canon-integrity
x0767-05 a6ee8cc86f80897d question canon-integrity
x0773-04 e04d966cf64c535d question canon-integrity
x0774-03 1d5ed9b450b05d95 question textual-purity
x0775-03 0b21e33d5797d42c question hebrew-script
x0777-03 4cd990a2eca2320f question hebrew-vowels
x0780-03 266cf06da29a4cdc rubric textual-purity
x0780-04 efc62038066a9ba5 question textual-purity biblical-originals
x0785-04 24ec857cebd394f6 question biblical-originals
x0788-04 6fdc77d2ee27e995 question biblical-originals
x0789-03 2b594787c758feab question biblical-originals
x0789-06 8032878707cd620c question biblical-originals
x0791-03 e5f188c5c859cee2 rubric authenticity
x0791-04 42d9bc2f2fc6fbe5 question authenticity
x0795-11 6c01cae823de8118 question authenticity
x0798-07 8a67043f9965e069 rubric old-testament-use
x0798-08 7d5a3d426d129886 question old-testament-use
x0801-07 3a426543af995bb9 question old-testament-use
x0803-04 4741d78d5d1bcc1a question trinity old-testament-use
x0807-04 2beb6447bd04f6b4 question canonical-books scriptural-canon
x0816-03 2b4cc259001ee26f rubric articles-of-faith
x0816-04 cf188bca697824e5 rubric
x0816-05 901a89de0cc176d4 definition articles-of-faith
x0820-04 288a32164017086d classification articles-of-faith
x0822-07 9d285527ec9c3852 rubric articles-of-faith
x0822-08 6ea863a453142990 distinction pure-mixed
x0823-05 724cefca2ac3a4c7 distinction fundamental-articles fundamental-grades faith-foundation
x0841-04 a35feb1af6c794fb classification articles-of-faith ai-analytic-method
x0842-03 dae95b49fe9827be application articles-of-faith
x0853-03 8c7c3828428bbb51 rubric
x0853-04 e688d6e7ecc8f4b2 rubric articles-of-faith
x0853-05 978b89fa153de7ee question articles-of-faith faith-necessities
x0856-05 1cc932ee2ec03595 question articles-of-faith faith-necessities
x0860-04 eb63435bb6ec234d question faith-necessities
x0862-04 3fed5da21f7f5fb7 question divine-essence faith-necessities
x0864-05 72f80cfa44ec606b question person-of-christ faith-necessities
x0882-03 4a28cd027cb25b62 question faith-necessities
x0887-04 53eaef8ed23837c1 question apostolic-creed-scope articles-of-faith
x0901-05 c205f20d19b2a81d question creeds faith-necessities
x0907-05 6ea90bc02887cff5 question implicit-faith fundamental-articles
x0918-04 6808580d6488c0f3 question faith-knowledge
x0922-04 1c94630032b71d0e question revelation holy-scripture articles-of-faith
x0924-04 9d26a8ac8a9d9d5b question doctrinal-inference articles-of-faith
x0930-02 ed3d22b29d1156ce rubric syncretism
x0950-02 45b4b165a1f2db7f rubric syncretism
x0950-03 addf68acfe185731 rubric
x0955-03 a590ac72e160dc2f rubric
x0955-04 78af23b15a9322de thesis apostolic-creed-scope
x0962-04 086fa3607bae8261 thesis tradition articles-of-faith
x0963-04 66a65e2cc1e056fe thesis creeds faith-necessities
x0966-04 40322f75a65c29bb thesis creeds
x0967-04 e2e3bc658b754d7b classification faith-order
x0971-03 29bcacbfa311ba58 thesis faith-order natural-light
x0974-04 25d5160f1954be0b question heresy
x0976-04 78e5b4d4da7a85ed thesis heresy
x0980-03 058224ad91961f95 thesis faith-order predestination
x0987-06 09bc43193e64cbbb question divine-essence faith-necessities
x0989-04 65b2c2cacb587f55 question forgiveness-of-sins justification eternal-life
x0996-04 ee9f6be143bdd690 question sacraments
x1000-04 a834d5c7ad3a6e59 thesis lords-supper syncretism
x1007-04 d01956b3d1315acc question trinity incarnation
x1019-03 175f2aa29be7f9dd thesis necessity-good-works
x1047-04 79281cc43e1ca8b5 rubric syncretism
x1053-05 a338f9440e0ff393 argument syncretism holy-spirit
x1056-04 a980986241379b04 argument syncretism church
x1060-03 b1869569344a6bfb argument syncretism
x1065-04 18f3d9992654a93e argument syncretism
x1075-04 98cf0f29904ea7a1 argument syncretism creeds
x1157-04 6bd804ecf1598750 argument syncretism
x1165-04 f3f1364503309c8b argument syncretism faith-foundation
x1176-04 b118afa126d9a2f4 argument syncretism antichrist
x1179-04 a5b3f0dd34706197 argument syncretism heresy
x1187-05 785a6416e5822815 argument syncretism
x1268-05 4552f18cd40181ce conclusion
"""

# Only analyze definite Latin collocations or specified local uses. Bare
# "ratio", "lex", "gratia", "spiritus" and "coena" can be misleading.
A = r'a(?:e|m|s|rum)?|is'
F = r'fide(?:s|i|m)?'
O = r'(?:us|um|i|o|os|is|orum)'
N = r'(?:o|onis|oni|one|onem|ones|onum|onibus)'
T = r'(?:s|tis|ti|te|tem|tes|tibus|tum)'
V = r'(?:um|i|o|a|is|orum)'
SCR = r'(?:(?:sacrae?|s\.) )?scripturae?(?: (?:sacrae?|s\.))?'
TH = rf'theologi(?:{A})'
TRAD = rf'traditi{N}'
LEX = rf'(?:lex|leg(?:is|e|i|em))'
WORDS = r'verb(?:um|i|o)'
CONS = r'consens(?:us|u|um|ui)'
SYN = r'symbol(?:um|i|o|a|is|orum)'
LATIN = (
    ('saving-faith',rf'{F} salvific(?:{A})|salvific(?:{A}) {F}'),
    ('explicit-faith',rf'{F} explicit(?:{A})|explicit(?:{A}) {F}'),
    ('implicit-faith',rf'{F} implicit(?:{A})|implicit(?:{A}) {F}'),
    ('righteousness-faith',rf'[ij]ustiti(?:{A}) fidei|fidei [ij]ustiti(?:{A})'),
    ('righteousness-works',rf'[ij]ustiti(?:{A}) operum|operum [ij]ustiti(?:{A})'),
    ('faith-foundation',rf'fundament{V} fidei|fidei fundament{V}'),
    ('faith-necessities',r'(?:creditu|scitu|cognitu) (?:ad salutem )?necessari(?:um|a|as|is|orum)|ad salutem (?:creditu |scitu |cognitu )necessari(?:um|a|as|is|orum)'),
    ('credenda-agenda',r'credenda et agenda|agenda et credenda'),
    ('necessity-good-works',rf'necessita{T} bonorum operum|bonorum operum necessitas|bonorum operum necessit(?:ate|atem|atis)'),
    ('ai-analytic-method',rf'method{O} analytic(?:{A})|analytic(?:{A}) method{O}'),
    ('ai-practical-habit',r'habitu(?:s|m)? practic(?:us|um|o|i)|practic(?:us|um|o|i) habitu(?:s|m)?'),
    ('ai-calov-scholastic',rf'{TH} scholastic(?:{A})|scholastic(?:{A}) {TH}'),
    ('ai-natural-theology',rf'{TH} naturali(?:s|um)?|{TH} naturalem|natural(?:is|em|i) {TH}'),
    ('ai-revealed-theology',rf'{TH} revelat(?:{A})|revelat(?:{A}) {TH}'),
    ('speculative-theology',rf'{TH} (?:theoretic|speculativ)(?:{A})|(?:theoretic|speculativ)(?:{A}) {TH}'),
    ('affective-theology',rf'{TH} affectiv(?:{A})|affectiv(?:{A}) {TH}'),
    ('ai-genus-of-theology',rf'(?:genus|gener(?:e|i|is)) (?:ss?\. )?theologiae|theologiae genus'),
    ('ai-object-of-theology',rf'ob[ij]ect{V} theologiae|theologiae ob[ij]ect{V}'),
    ('ai-end-of-theology',r'fin(?:is|em|e|i) theologiae|theologiae fin(?:is|em|e|i)'),
    ('ai-principle-of-theology',rf'principi{V} (?:ss?\. )?theologiae|theologiae principi{V}'),
    ('ai-calov-conscience',rf'conscienti(?:{A})'),
    ('ai-fiducia',rf'fiduci(?:{A}) (?:in (?:deo|christo)|cordis)'),
    ('ai-imago-dei',r'imag(?:o|inis|ini|inem|ine) dei|dei imag(?:o|inis|ini|inem|ine)'),
    ('ai-hypostatic-union',rf'uni{N} hypostatic(?:{A})|hypostatic(?:{A}) uni{N}'),
    ('ai-mystical-communion',rf'communi{N} mystic(?:{A})|mystic(?:{A}) communi{N}'),
    ('spiritual-fellowship',r'fratr(?:es|ibus|um) spiritual(?:es|ibus|ium)|spiritual(?:es|ibus|ium) fratr(?:es|ibus|um)'),
    ('infant-baptism',rf'baptism{O} (?:parvulorum|infantum|infantium)|(?:parvulorum|infantum|infantium) baptism{O}|paedobaptism{O}'),
    ('means-grace',rf'medi{V} gratiae|gratiae medi{V}'),
    ('divine-essence',rf'essenti(?:{A}) (?:dei|divin(?:{A}))|(?:dei|divin(?:{A})) essenti(?:{A})'),
    ('divine-will',rf'volunta{T} (?:dei|divin(?:{A}))|(?:dei|divin(?:{A})) volunta{T}'),
    ('eternal-damnation',rf'damnati{N} aetern(?:{A})|aetern(?:{A}) damnati{N}'),
    ('satisfaction',rf'satisfacti{N} (?:[ij]esu )?christi|christi satisfacti{N}'),
    ('conversion',rf'conversi{N} (?:ad deum|peccatoris|hominis|hominum)|ad deum conversi{N}'),
    ('person-of-christ',rf'person(?:{A}) (?:[ij]esu )?christi|christi person(?:{A})'),
    ('atoning-blood',r'sangu(?:is|in(?:em|is|i|e)) (?:[ij]esu )?christi|christi sangu(?:is|in(?:em|is|i|e))'),
    ('bodily-presence',rf'praesenti(?:{A}) corporis (?:et sanguinis )?christi|corporis christi praesenti(?:{A})'),
    ('law',rf'{LEX} (?:dei|divin(?:{A})|mosaica|mosaicam|mosaicae|moysis)|(?:dei|divin(?:{A})) {LEX}'),
    ('decalogue',rf'decalog{O}|decem praecepta'),
    ('word-of-god',rf'{WORDS} divin{V}|divin{V} {WORDS}'),
    ('unwritten-word',rf'{WORDS} (?:dei )?non script{V}|(?:non script{V}) (?:dei )?{WORDS}'),
    ('inspiration',r'θεοπνευστι(?:α[σν]?|αι|ασ|αν)|θεοπνευστ(?:οσ|ου|ον|οι|ουσ|οισ|ων|α|η|ην)|divinitus inspirat(?:um|a|ae|i|am|o|is)'),
    ('verbal-inspiration',rf'inspirati{N} (?:singulorum )?verborum|verborum inspirati{N}|verba singula dictata'),
    ('immediate-revelation',rf'revelati{N} immediat(?:{A})|immediat(?:{A}) revelati{N}'),
    ('natural-light',r'lum(?:en|inis|ine|ini) naturae|naturae lum(?:en|inis|ine|ini)'),
    ('human-reason',rf'rati{N} human(?:{A})|human(?:{A}) rati{N}'),
    ('apostolic-tradition',rf'{TRAD} apostolic(?:{A})|apostolic(?:{A}) {TRAD}|{TRAD} apostolorum'),
    ('tradition',rf'{TRAD}'),
    ('patristic-consensus',rf'{CONS} (?:ss?\. |veterum )?patrum|patrum {CONS}'),
    ('conciliar-decrees',rf'conciliorum decret{V}|decret{V} conciliorum'),
    ('ecclesial-authority',rf'auc?torita{T} ecclesiae|ecclesiae auc?torita{T}'),
    ('scripture-authority',rf'auc?torita{T} {SCR}|{SCR} auc?torita{T}'),
    ('scripture-efficacy',rf'efficaci(?:{A}) {SCR}|{SCR} efficaci(?:{A})'),
    ('scripture-sufficiency',rf'(?:sufficienti(?:{A})|perfecti{N}) {SCR}|{SCR} (?:sufficienti(?:{A})|perfecti{N})'),
    ('scripture-necessity',rf'necessita{T} {SCR}|{SCR} necessitas'),
    ('scripture-interpreter',r'sui ?ipsius interpres|semetipsam interpretandi|sui interpres'),
    ('self-attestation',r'αυτοπιστ(?:οσ|ον|οι|ια|ιαν|ιασ)|αυτοπιστια'),
    ('canon-integrity',rf'integrita{T} canonis|canonis integrita{T}'),
    ('textual-purity',rf'(?:purita{T}|sincerita{T}) fontium|fontium (?:purita{T}|sincerita{T})'),
    ('biblical-originals',r'textu(?:s|m)? (?:h?ebrae|graec|original|primigeni)(?:us|um|i|o|em|is)?'),
    ('hebrew-vowels',r'punct(?:a|is|orum|um) vocal(?:ia|ibus|ium|e)|vocal(?:ia|ibus|ium|e) punct(?:a|is|orum|um)'),
    ('scripture-sense',rf'sensu(?:s|m)? {SCR}|{SCR} sensu(?:s|m)?|sensu(?:s|m)? litt?eral(?:is|i|em|es)'),
    ('figurative-language',rf'locuti{N} figurat(?:{A})|parabol(?:{A})'),
    ('illumination',rf'illuminati{N} (?:divin(?:{A})|spiritus (?:s\.|sancti))|divin(?:{A}) illuminati{N}'),
    ('canonical-books',r'libr(?:i|os|is|orum) canonic(?:i|os|is|orum)|canonic(?:i|os|is|orum) libr(?:i|os|is|orum)'),
    ('apocrypha',r'apocryph(?:a|is|os|i|orum|um)'),
    ('canon-law',r'(?:[ij]us|[ij]uris|[ij]ure|[ij]uri) canonic(?:um|i|o)'),
    ('creeds',rf'libr(?:i|os|is|orum) symbolic(?:i|os|is|orum)|symbolic(?:i|os|is|orum) libr(?:i|os|is|orum)'),
    ('ecumenical-creeds',rf'{SYN} oecumenic{V}|oecumenic{V} {SYN}'),
    ('arianism',rf'arianism{O}'),
    ('pelagianism',rf'pelagianism{O}'),
    ('papal-theology',rf'papism{O}'),
    ('zwingli-calvin',rf'[zt]vinglio-calvinism{O}'),
    ('socinianism',rf'socinianism{O}'),
    ('arminianism',rf'arminianism{O}'),
    ('anabaptism',rf'anabaptism{O}'),
    ('weigelianism',rf'weigelianism{O}'),
    ('atheism',rf'atheism{O}'),
    ('epicureanism',rf'epicureism{O}'),
    ('enthusiasm',rf'enthusiasm{O}'),
    ('divination',rf'divinati{N}|θεομαντεια[σν]?'),
    ('antichrist',rf'anti-?christ{O}'),
    ('synergism',rf'synergism{O}'),
    ('priesthood',rf'sacerdoti{V}'),
    ('ministry',rf'ministeri{V} (?:verbi|docendi)|verbi ministeri{V}'),
)
# Names in these categories are labels for historical language, not supplied
# personal identifiers. Preserve the witness's wording and quoted polemic.
OTHER = (
    ('apostles','Group','Apostles',r'apostol(?:orum|os|is)'),
    ('prophets','Group','Prophets',r'prophet(?:arum|as|is)'),
    ('papists','Group','Papists (historical polemical term)',r'papist(?:ae|is|as|arum)'),
    ('pontificians','Group','Pontificians (historical polemical term)',r'pontifici(?:os|orum)'),
    ('jewish-people','Group','Jews in Calov’s account',r'[ij]udae(?:i|is|os|orum)'),
    ('arians','Group','Arians',r'arian(?:i|is|os|orum)'),
    ('anti-trinitarians','Group','Anti-Trinitarians',r'anti-?trinitari(?:i|is|os|orum)'),
    ('synergists','Group','Synergists',r'synergist(?:ae|is|as|arum)'),
    ('augustine','Person','Augustine of Hippo',r'augustinus'),
    ('ai-ded-jerome','Person','Jerome',r'hieronym(?:us|um|i|o)(?!\s+(?:zanch\w*|savonarol\w*|[ae]mili\w*))'),
    ('ai-ded-irenaeus','Person','Irenaeus of Lyons',r'irenae(?:us|i|um|o)'),
    ('ai-melchior-cano','Person','Melchior Cano',r'melchior(?:e|em|is)? can(?:us|i|um|o)'),
    ('cassander','Person','Georg Cassander',rf'cassandr(?:um|o|i)|cassander'),
    ('faustus-socinus','Person','Faustus Socinus',rf'faust{O} socin{O}'),
    ('gregory-nyssa','Person','Gregory of Nyssa',r'gregor(?:ius|ii|io|ium|\.) nyssen(?:us|um|o|i|\.)'),
    ('ai-ded-nazianzen','Person','Gregory of Nazianzus',r'gregor(?:ius|ii|io|ium|\.) nazianzen(?:us|um|o|i|\.)'),
    ('ai-ded-rivet','Person','André Rivet',r'andr(?:eas|eae|\.) rivet(?:us|i|o|um)'),
    ('apostles-creed','Work','Apostles’ Creed',rf'{SYN} apostol(?:ic{V}|orum|\.)|apostolic{V} {SYN}'),
    ('augsburg-confession','Work','Augsburg Confession',
     rf'(?:aug(?:ust|ustanae?)?\.|augustan(?:{A})) (?:conf(?:ess)?\.|confessi{N})|(?:conf(?:ess)?\.|confessi{N}) august(?:\.|an(?:{A}))'),
    ('formula-concord','Work','Formula of Concord',r'form(?:ul)?\. concord(?:iae|\.)|formulae? concord\.'),
    ('vulgate','Work','Vulgate',rf'vulgat(?:{A}) (?:versi{N}|editi{N})'),
    ('septuagint','Work','Septuagint',r'lxx\.? interp(?:ret(?:um|es|ibus)|p?\.)|septuaginta interpret(?:um|es|ibus)'),
    ('quran','Work','Qur’an',rf'alcoran{O}'),
    ('talmud','Work','Talmud',r'thalmude?|talmude?'),
    ('council-ephesus','Event','Council at Ephesus',rf'concili{V} ephesin{V}|ephesin{V} concili{V}'),
    ('council-chalcedon','Event','Council of Chalcedon',rf'concili{V} chalcedonens(?:e|is|i)|chalcedonens(?:e|is|i) concili{V}'),
    ('leipzig','Event','Leipzig colloquy',rf'lipsiens(?:e|is|i) colloqui{V}'),
)


# Grammatical signals, not judgments of validity or speaker identification.
# Keep objections apart from objectum and ordinary references to writings
# titled Responsio. The short forms are particularly liable to false positives.
CUES = (
    ('reply', r'(?:^|(?<=[.?!:;] )|(?<=at ))(?:resp[.:](?!\s*(?:(?:1|i)\.?\s*)?(?:ad\s+|c\.|cont[r.]|th\.|m\. ))|respondeo\b|respondetur\b|respondendum est\b)'),
    ('objection', r'\b(?:ob[ij]i?ci(?:t|tur|unt|untur|as|at|ant)|ob[ij]ection(?:es|em)|ob[ij]ectio)\b'),
    ('objection', r'^(?:excipit|excipiunt|excipias|exceptiones)\b'),
    ('proof', r'\b(?:probamus|demonstramus|probatur|demonstratur|ostenditur|evincitur|probabimus)\b'),
    ('argument', r'^(?:argumentum|argumenta)\b'),
    ('argument', r'^(?:\(\d+\)|(?:[ivxlc]+|\d+)\.)\s+ab? [a-z]+\b'),
    ('inference', r'\b(?:ergo|igitur|proinde|itaque|ideoque|quocirca|hinc sequitur|inde sequitur)\b'),
    ('concession', r'\b(?:concedimus|concedo|concedatur|fatemur|fateor|quamquam|quanquam|etiamsi)\b'),
    ('distinction', r'\b(?:distingu(?:o|imus|endum|enda|endus|endae|itur|untur)|discernend(?:a|um) (?:est|sunt))\b'),
    ('classification',r'\b(?:distribuitur|distribuuntur|dividi (?:potest|possunt)|dividitur|dividuntur)\b'),
    ('reported-speech',r'\b(?:inquit|inquiunt|ait|aiunt|scribit|scribunt|ut (?:ait|dicit))\b'),
    ('definition', r'\b(?:definitio (?:est|absolvitur)|definimus|definitur|definiuntur)\b'),
    ('conclusion',r'\b(?:concludimus|concludo|concluditur|hinc concludi)\b'),
)
MARKERS = [(role,re.compile(pat)) for role,pat in CUES]
HEADINGS = {}
for line in SUBJECTS.strip().splitlines():
    suffix,stamp,role,*topics = line.split()
    key='cal-v1-'+suffix
    if key in HEADINGS:
        raise ValueError('Duplicate reading of '+key)
    HEADINGS[key] = stamp,role,topics

KINDS, LABELS, EDGES = {},{},[]
for row in CONCEPTS.strip().splitlines():
    key,label,near = row.split('|')
    KINDS[key], LABELS[key] = 'Concept',label
    EDGES.extend((key,target) for target in near.split())
for row in ASSOCIATIONS.strip().splitlines():
    key,*near = row.split()
    EDGES.extend((key,target) for target in near)
for key,kind,label,_ in OTHER:
    KINDS[key], LABELS[key] = kind,label

# A separate folded projection retains the exact range even when a ligature
# expands or the original contains a supplementary-plane character.
FORMS = list(LATIN)+[(key,pat) for key,_,_,pat in OTHER]
TOKEN = re.compile(r'(?<!\w)(?:'+'|'.join('('+pattern+')' for _,pattern in FORMS)+r')(?!\w)')
if TOKEN.groups!=len(FORMS):
    raise ValueError('All internal regular expression groups must be noncapturing')


def _clip(t, n=90):
    return t if len(t)<=n else t[:n].rsplit(' ',1)[0]


def _normal(label):
    return ' '.join(label.casefold().replace('’',"'").split())


def _structure(records, headings=HEADINGS):
    """Never infer a discourse boundary from page number or question numeral."""
    scope=None
    for b in records:
        if b['part'] in {'front','index','errata'} or b['role']=='prefix':
            scope=None
        if b['part']!='body':
            continue
        anchor=headings.get(b['id'])
        if anchor:
            if sha256(b['text'].encode()).hexdigest()[:16]!=anchor[0]:
                raise ValueError('Recheck the heading against the revised text '+b['id'])
            scope=b['id']
        elif (b['role'].endswith('heading') or b['role'] in ('chapter','section')) and (
            b['id'] not in ('cal-v1-x0172-05','cal-v1-x0647-06')):
            # An unreviewed new heading cannot silently inherit the previous scope.
            scope=None
        if scope:
            b['scope']=scope


def suppress_pattern(b,m):
    """Retain initial machine evidence for reproducible input hashes and comparison."""
    if m.get('run') not in ('calov-v01-patterns-001','calov-v02-patterns-001','calov-v03-patterns-001') or m.get('review')!='candidate':
        return
    b.setdefault('evidenceOrder',[v['id'] for v in b['mentions'] if not v.get('packet') and v.get('run') not in (RUN,'calov-v02-semantics-001','calov-v03-semantics-001')])
    b['mentions'].remove(m)
    b.setdefault('supersededPatterns',[]).append(m)



def contextual_matches(records, catalog, run_id=RUN):
    """Retain historical evidence separately for misleading lexical matches."""
    # Keys are exact pattern occurrence IDs, including the passage and form.
    exclusions={
        'election':{
            'm-896f5d7e77d48ef9', # etymology of religio
            'm-cf1f7b26ef9fe3a8', # Roman king
            'm-f0a083486577e5ba', # canonical election of a pontiff
            'm-db95f975c456f4af','m-741dbd597c6810c7', # Ebionite Christology
            'm-bcb825c0a9f01b44', # human power of choice
        },
        'reprobation':{
            'm-b16158acc25729d6', # rejection of heresies
            'm-7555f109e99603c0','m-132605b68399b577','m-d7f0f50526c823d4', # of papism
            'm-be2aa69c26722def','m-1799a64a7f0a43f5', # of necessity of works
        },
        'absolution':{
            'm-9f7820c6fce8b623','m-15eb2eb73366d8ef','m-39583430ba25874c', # exoneration
        },
        'arminius':{'m-51e605566e1cb595'}, # modern Arminians
        'augustine':{'m-050488757a3c2b0a','m-bae294a5f18e98b4'}, # Augustini Nebiensis
        'faith':{ # fide dignus, credible or trustworthy
            'm-57e3639397565d5e','m-03ca0a99245d6636','m-c12a5e1fef9e58d5',
            'm-2e0eff7334537caa','m-d0b26db93b003bc0','m-42aba80fdd7596cb',
        }
    }
    key='ai-qiv-steuco'
    total=0
    for b in records:
        for m in list(b['mentions']):
            if m.get('id') in exclusions.get(m['entity'],()):
                suppress_pattern(b,m)
        if key not in catalog or 'Steu' not in b['text'] or b['role']=='fw':
            continue
        for hit in re.finditer(r'\bAugust(?:inus|ino|in\.|\.) Steuch(?:us|o|\.)',b['text']):
            start,end=(len(b['text'][:n].encode('utf-16-le'))//2 for n in hit.span())
            for m in list(b['mentions']):
                if m['start']==start and m['entity']=='augustine':
                    suppress_pattern(b,m)
            # Respect pre-existing packet mentions and author-index links.
            if any(m['start']<end and start<m['end'] for m in b['mentions']+b.get('links',[])):
                continue
            b['mentions'].append(dict(id='sem-'+_short(run_id,b['id'],start,hit[0],key),
                start=start,end=end,form=hit[0],entity=key,kind='person',review='candidate',run=run_id))
            catalog[key]['terms'].append([b['zone'],hit[0]])
            total+=1
    removed={(m['entity'],m['form']) for b in records for m in b.get('supersededPatterns',[])}
    kept={(m['entity'],m.get('form')) for b in records for m in b['mentions']}
    for code,form in removed-kept:
        a=catalog[code]
        a['terms']=[row for row in a['terms'] if row[1]!=form]
    return total

def annotate(records,authorities,pages, *, headings=HEADINGS, method=METHOD,
             labels_by_id=LABELS, kinds=KINDS, edges_to_add=()):
    """Add independent evidence after packet validation and before chunking."""
    run_id=method["id"]
    catalog={a['id']:a for a in authorities}
    replacements=contextual_matches(records,catalog,run_id)
    labels=defaultdict(list)
    spellings=defaultdict(set)
    for a in authorities:
        labels[a['kind'],_normal(a['label'])].append(a['id'])
        spellings[a['id']].update(t[1] for t in a.get('terms',[]))
    aliases={}
    for k,label in labels_by_id.items():
        exact=labels[kinds[k],_normal(label)]
        aliases[k]=exact[0] if k not in catalog and len(exact)==1 else k
    canonical=lambda k:aliases.get(k,k)
    counts=Counter(mentions=replacements,topics=0,phrases=0,newAuthorities=0,discourse=0,headings=0,scopedBlocks=0)
    roles=Counter()
    touched=set()

    def authority(key):
        code=canonical(key)
        if code not in catalog:
            if key not in labels_by_id:
                # A previously proposed identity has been withdrawn or is absent
                # in this subset. Do not reconstruct it from an obsolete name.
                return None
            info=('Proposed grouping of terms and subjects. Read the question and its argument before assigning a position.'
                  if kinds[key]=='Concept' else 'Proposed identification from the wording of the passage. Check the reference in context.')
            entry=dict(id=code,kind=kinds[key],label=labels_by_id[key],info=info,terms=[],topics=[],
                       review='candidate',run=run_id)
            catalog[code]=entry
            authorities.append(entry)
            counts['newAuthorities']+=1
        a=catalog[code]
        if a['kind']!=kinds.get(key,'Concept'):
            raise ValueError('Unexpected authority kind '+code)
        return a

    _structure(records,headings)
    for b in records:
        if b['part'] not in {'body','margin','front'} or b['role'] in {'fw','prefix'}:
            continue
        text=b['text']
        key=b['id']
        shadow,origin,units=_projection(text)
        old_len=sum(len(b.get(k,[])) for k in ('mentions','phrases','topics','discourse'))
        seen_topics={t['concept'] for t in b['topics']}
        seen_cues={(v['role'],v['start'],v['end']) for v in b.get('discourse',[])}
        inline=b['mentions']+b.get('links',[])
        spans=b['mentions']+b.get('phrases',[])

        def cue(role, i, j):
            start,end=units[i],units[j]
            if i>=j or (role,start,end) in seen_cues:
                return
            evidence=text[i:j]
            b.setdefault('discourse',[]).append(dict(
                id='sig-'+_short(run_id,key,role,start,evidence),role=role,evidence=evidence,
                start=start,end=end,run=run_id,review='candidate'))
            seen_cues.add((role,start,end))
            roles[role]+=1
            counts['discourse']+=1

        def subject(k,role,evidence,method):
            code=canonical(k)
            if code in seen_topics or not evidence:
                return
            a=authority(k)
            if not a:
                return
            if a['kind']!='Concept' or evidence not in text:
                raise ValueError('Check topic evidence '+key+' '+code)
            b['topics'].append(dict(id='sub-'+_short(run_id,key,code,role,evidence),
                concept=code,role=role,evidence=evidence,method=method,review='candidate',run=run_id))
            seen_topics.add(code)
            a.setdefault('topics',[]).append([b['zone'],role])
            counts['topics']+=1

        anchor=headings.get(key)
        if b.get('scope'):
            counts['scopedBlocks']+=1
        if anchor:
            counts['headings']+=1
            _,role,subjects=anchor
            cue(role,0,len(_clip(text)))
            for k in subjects:
                subject(k,'main-treatment',text,'indexed-heading')
        elif b['part']=='body':
            for role,pattern in MARKERS:
                for match in pattern.finditer(shadow):
                    cue(role,origin[match.start()],origin[match.end()])
        if 'discourse' in b:
            b['discourse'].sort(key=lambda x:(x['start'],x['end'],x['role']))

        governing=headings.get(b.get('scope'),(None,None,[]))
        scope_subjects={canonical(k) for k in governing[2]} if governing[1]!='rubric' else set()
        for m in TOKEN.finditer(shadow):
            k=FORMS[m.lastindex-1][0]
            code=canonical(k)
            i,j=origin[m.start()],origin[m.end()]
            start,end=units[i],units[j]
            if any(s['entity']==code and s['start']<end and start<s['end']
                   for s in b.get('supersededPatterns',())):
                continue
            if start>=end or any(link['start']<end and start<link['end'] for link in b.get('links',[])):
                continue
            if any(s['start']<end and start<s['end'] and
                   (s['entity']==code or (s['start']<=start and end<=s['end'])) for s in spans):
                continue
            clash=any(s['start']<end and start<s['end'] for s in inline)
            if clash and not (' ' in text[i:j] and kinds.get(k,'Concept')=='Concept'):
                continue
            # Complete collocations with an existing shorter control belong in
            # the index only. The displayed text still has just one control.
            if clash and any(s['start']<end and start<s['end'] and
                             (s['start']<start or s['end']>end) for s in spans):
                continue
            a=authority(k)
            if not a:
                continue
            form=text[i:j]
            field='phrases' if clash else 'mentions'
            entry=dict(id='sem-'+_short(run_id,key,start,form,code),entity=code,form=form,
                       kind=a['kind'].lower(),start=start,end=end,review='candidate',run=run_id)
            if a['kind']=='Concept':
                entry['concept']=code
            b.setdefault(field,[]).append(entry)
            spans.append(entry)
            if not clash:
                inline.append(entry)
            if form not in spellings[code]:
                a.setdefault('terms',[]).append([b['zone'],form])
                spellings[code].add(form)
            counts[field]+=1

        # No blind inheritance. Only a local term with the same subject as
        # the governing heading can extend that treatment into the argument.
        if not anchor and b['part']=='body':
            for s in sorted(spans,key=lambda v:v['start']):
                concept=s.get('concept')
                if concept in scope_subjects and concept not in {'theology','religion','holy-scripture','faith','church'}:
                    subject(concept,'main-treatment',s['form'],'scope-and-local-evidence')
        if sum(len(b.get(k,[])) for k in ('mentions','phrases','topics','discourse'))>old_len:
            touched.add(b['seq'])

    edges=set()
    for a,b in [*EDGES,*edges_to_add]:
        x,y=canonical(a),canonical(b)
        if x==y or not all(k in catalog and catalog[k]['kind']=='Concept' for k in (x,y)):
            continue
        edges.add(tuple(sorted((x,y))))
    for x,y in sorted(edges):
        for source,target in ((x,y),(y,x)):
            row=catalog[source].setdefault('related',[])
            if target not in row:
                row.append(target)

    return dict(run=method,roles=dict(sorted(roles.items())),relatedPairs=len(edges),
                pagesWithAdditions=len(touched),**counts)



def group_candidates(records,authorities,proposals):
    """Project independently proposed identities onto navigable groups after intake.

    Keep the packet keys and both sets of evidence for editorial review. The
    direction of an alias is local to this edition, never an owl:sameAs link.
    """
    catalog={a['id']:a for a in authorities}
    mapping={}
    for p in proposals:
        a,b=p['source'],p['target']
        if a in mapping or a==b or not a.startswith('ai-') or not p['reason'].strip():
            raise ValueError('Invalid grouping '+a)
        if a not in catalog or b not in catalog:
            continue  # A section may still be absent in a work-in-progress build.
        if catalog[a]['kind']!=catalog[b]['kind'] or catalog[a]['kind'] in {'Scripture','Index heading'}:
            raise ValueError('Incompatible grouping '+a)
        mapping[a]=b
    if set(mapping)&set(mapping.values()):
        raise ValueError('Use a single stable target per group')
    for p in proposals:
        src=p['source']
        if src not in mapping:
            continue
        a,b=catalog[src],catalog[mapping[src]]
        b.setdefault('groupedRecords',[]).append(dict(id=src,label=a['label'],info=a['info'],
                run=a.get('run'),reason=p['reason'],review='candidate'))
        for alias in [a['label'],*a.get('aliases',[])]:
            if alias!=b['label'] and alias not in b.setdefault('aliases',[]):
                b['aliases'].append(alias)
        for term in a.get('terms',[]):
            if term not in b.setdefault('terms',[]):
                b['terms'].append(term)
    code=lambda k:mapping.get(k,k)
    edges={tuple(sorted((code(a['id']),code(r)))) for a in authorities
           for r in a.get('related',[]) if code(a['id'])!=code(r)}
    authorities[:]=[a for a in authorities if a['id'] not in mapping]
    for a in authorities:
        a.pop('related',None)
        a['topics']=[]
    for a,b in sorted(edges):
        catalog[a].setdefault('related',[]).append(b)
        catalog[b].setdefault('related',[]).append(a)
    merged=0
    for b in records:
        for m in b['mentions']+b.get('phrases',[]):
            if m['entity'] in mapping:
                m['sourceAuthority']=m['entity']
                m['entity']=code(m['entity'])
                if m.get('concept'):
                    m['concept']=m['entity']
        subjects=defaultdict(list)
        for t in b['topics']:
            if t['concept'] in mapping:
                t['sourceAuthority']=t['concept']
                t['concept']=code(t['concept'])
            subjects[t['concept']].append(t)
        b['topics']=[]
        for cid,items in subjects.items():
            top=max(items,key=lambda x:(x['review']=='accepted',x['role']=='main-treatment',x.get('run')!=RUN))
            if len(items)>1:
                top['additionalEvidence']=[m for m in items if m is not top]
                merged+=len(items)-1
            b['topics'].append(top)
            catalog[cid]['topics'].append([b['zone'],top['role']])
    return dict(groupedIds=len(mapping),coincidentSubjects=merged,relatedPairs=len(edges))


# Compact JSON-LD. No remote context is fetched. Stable local identifiers for
# concept records are separate from URIs for each edition's annotation evidence.
CTX={
    'oa':'http://www.w3.org/ns/oa#','skos':'http://www.w3.org/2004/02/skos/core#',
    'dct':'http://purl.org/dc/terms/','rdf':'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
    'prov':'http://www.w3.org/ns/prov#','cal':'https://github.com/wlslibrary/calov#',
    'iid':'dct:identifier','text':'rdf:value','role':'cal:role','field':'cal:field',
    'status':'cal:reviewStatus','method':'cal:method','evidence':'cal:evidence',
    'target':'oa:hasTarget','selector':'oa:hasSelector','start':'oa:start',
    'end':'oa:end','exact':'oa:exact','prefix':'oa:prefix','suffix':'oa:suffix',
    'label':{'@id':'skos:prefLabel','@language':'en'},
    'related':{'@id':'skos:related','@type':'@id'},
    'body':{'@id':'oa:hasBody','@type':'@id'},
    'source':{'@id':'oa:hasSource','@type':'@id'},
    'inScheme':{'@id':'skos:inScheme','@type':'@id'},
    'scope':{'@id':'cal:underHeading','@type':'@id'},
    'run':{'@id':'prov:wasGeneratedBy','@type':'@id'},
    'partOf':{'@id':'dct:isPartOf','@type':'@id'},
}
FIELDS=('mentions','phrases','topics','discourse','links')


def _points(text, start, end):
    """Convert JavaScript ranges to Unicode code points for Web Annotation."""
    if text.isascii() or len(text.encode('utf-16-le'))==2*len(text):
        return start,end
    raw=text.encode('utf-16-le')
    return len(raw[:2*start].decode('utf-16-le')),len(raw[:2*end].decode('utf-16-le'))


def _uid(branch,local):
    return uuid5(NAMESPACE_URL,'https://github.com/wlslibrary/calov/'+branch+'/'+local).urn


def write_graph(data,destination):
    """Export evidence including earlier layers. Never publish the private graph."""
    w=data['work']
    rev=w['revision']
    passages=data['passages']
    graph=[]
    collection=_uid('reading',rev)
    scheme=_uid('scheme','theological-concepts')
    graph.append({'@id':collection,'@type':'dct:BibliographicResource','iid':w['snapshot'],
                  'cal:revision':rev,'dct:title':w['title'],'status':'private-review'})
    graph.append({'@id':scheme,'@type':'skos:ConceptScheme','dct:title':'Theological concepts for review',
                  'status':'provisional'})
    # A local ID is never evidence that two records in different volumes coincide.
    scope='record/v%02d'%w['volume'] if w.get('review3') else 'record'
    auth={a['id']:_uid(scope,a['id']) for a in data['authorities']}
    source={b['id']:_uid(rev+'/passage',b['id']) for b in passages}
    roles={m['role']:_uid('role',m['role']) for b in passages for m in b.get('discourse',[])}
    runs={m['run']:_uid(rev+'/process',m['run']) for b in passages for field in FIELDS for m in b.get(field,[])}
    for role,uri in sorted(roles.items()):
        graph.append({'@id':uri,'@type':'cal:DiscourseRole','iid':role,'dct:title':role.replace('-',' ')})
    method=next((r for r in data.get('annotationRun',{}).get('runs',[])
                 if '-semantics-' in r.get('id','')),METHOD)
    for run,uri in sorted(runs.items()):
        node={'@id':uri,'@type':'prov:Activity','iid':run}
        if run==method['id']:
            node['method']=method['method']
            node['dct:description']=method['agent']
        graph.append(node)
    for a in data['authorities']:
        node={'@id':auth[a['id']],'iid':a['id'],'cal:kind':a['kind'],'status':a.get('review','candidate')}
        if a['kind']=='Concept':
            node.update({'@type':'skos:Concept','inScheme':scheme,'label':a['label']})
            if a.get('related'):
                node['related']=[auth[id_] for id_ in a['related']]
                node['cal:relationStatus']='candidate'
                node['cal:relationMethod']=method['id']
        else:
            node.update({'@type':'cal:AuthorityRecord','dct:title':a['label']})
        if a.get('authorityKey'):
            node['cal:proposedAuthorityKey']=a['authorityKey']
        if a.get('withheld'):
            node['status']='withheld'
        if a.get('crossVolume'):
            node['cal:proposedParallel']=[{'@id':_uid('record/v%02d'%x['volume'],x['authority'])}
                                          for x in a['crossVolume']]
        if a.get('info'):
            node['dct:description']=a['info']
        if a.get('groupedRecords'):
            node['cal:groupedId']=[r['id'] for r in a['groupedRecords']]
            node['cal:groupingStatus']='candidate'
        graph.append(node)
    for b in passages:
        key=b['id']
        text=b['text']
        p={'@id':source[key],'@type':'cal:ReadingBlock','iid':key,'text':text,'partOf':collection,
           'cal:leaf':b['seq'],'cal:sourceRole':b['role']}
        if b.get('scope') and b['scope']!=key:
            p['scope']=source[b['scope']]
        graph.append(p)
        for field in FIELDS:
            for m in b.get(field,[]):
                if field=='discourse':
                    body=roles[m['role']]
                elif field=='links':
                    body=source[m['target']]
                elif field=='topics':
                    body=auth[m['concept']]
                else:
                    body=auth[m['entity']]
                item={'@id':_uid(rev+'/annotation',m['id']),'@type':'oa:Annotation',
                      'iid':m['id'],'field':field,'run':runs[m['run']],'body':body,
                      'status':m['review'],'partOf':collection}
                for prop in ('role','method'):
                    if prop in m:
                        item[prop]=m[prop]
                quote=m.get('form') or m.get('quote') or m.get('evidence')
                target={'@id':source[key]}
                if 'start' in m:
                    i,j=_points(text,m['start'],m['end'])
                elif quote and text.count(quote)==1:
                    i=text.index(quote)
                    j=i+len(quote)
                else:
                    # No unique span supplied for the topic. Keep the passage
                    # as target without manufacturing an occurrence position.
                    if quote:
                        if quote not in text:
                            raise ValueError('Topic evidence mismatch '+m['id'])
                        item['evidence']=quote
                    i=j=None
                if i is not None:
                    if not (0<=i<j<=len(text) and text[i:j]==quote):
                        raise ValueError('Invalid source quotation '+m['id'])
                    target={'@type':'oa:SpecificResource','source':source[key],
                            'selector':[{'@type':'oa:TextQuoteSelector','exact':quote,
                                'prefix':text[max(0,i-28):i],'suffix':text[j:j+28]},
                                {'@type':'oa:TextPositionSelector','start':i,'end':j}]}
                item['target']=target
                graph.append(item)
    if len({k['@id'] for k in graph})!=len(graph):
        raise ValueError('Duplicate semantic graph identifier')
    # Stream graph elements so there is no second whole-document string.
    with Path(destination).open('w',encoding='utf-8') as fp:
        json.dump({'@context':CTX,'@graph':graph},fp,separators=(',',':'),ensure_ascii=False)
        fp.write('\n')
