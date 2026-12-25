"""Растения, которых не было в первых тридцати семи: сезонные, травы, новые овощи и цветы. Их листы идут после птиц.
Лежат отдельно от pictures.py, чтобы из-за нового растения не резать заново остальные картинки.

На каждое растение один лист 4 на 4: рост в 16 шагов, как у обычных растений. И один общий лист на группу: сначала урожай для склада, потом те же растения, если их не собрали вовремя.
Цены, сроки и время года лежат в shared/plants.json. Имена спрайтов: crop_kale_g1..g16, crop_kale_dry, item_kale.
Новое растение: строка в shared/plants.json, описание в DRAW и имя в GROUPS. Номера листов идут подряд, поэтому новые группы дописывайте в конец.
"""
import json
import os

import pictures as P
from birds import SHEETS as BIRDS

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "shared", "plants.json"), encoding="utf-8") as _f:
    PLANTS = json.load(_f)
# группа листов: этап, растения по порядку, по чему делить общие листы на файлы (зимой летнее не нужно)
GROUPS = [
    ("Зимние растения", "kale sprouts hellebore mandarin ice_rose"),
    ("Весенние растения", "snowdrop daffodil rhubarb ramson"),
    ("Летние растения", "cornflower poppy currant lavender"),
    ("Осенние растения", "turnip chrysanthemum cranberry garlic"),
    ("Травы и овощи", "mint basil dill cauliflower artichoke physalis cotton pineapple"),
    ("Новые цветы", "dandelion peony iris lily hydrangea cactus strelitzia scarlet"),
    ("Сезонные цветы", "poinsettia cyclamen crocus forgetmenot snapdragon mallow aster dahlia"),
]
WHAT = {"winter": "зимнее растение", "spring": "весеннее растение", "summer": "летнее растение", "autumn": "осеннее растение", "": "растение"}

# начало роста: у обычных растений, у луковиц, у широколистных и у кактуса, у которого листьев нет совсем
_LEAF = P._early[:4]
_BULB = [("три острых ростка", "three tiny pointed green tips close together, just out of the ground"), ("ростки вытянулись", "the tips are twice as tall and begin to part into narrow leaves"),
         ("первые узкие листья", "a few short narrow upright leaves"), ("маленький пучок", "a small tuft of narrow leaves")]
_ROLL = [("три свёрнутых ростка", "three tiny rolled light-green tips close together, just out of the ground"), ("ростки разворачиваются", "the tips unroll into small pointed leaves"),
         ("первые широкие листья", "a few short broad pointed leaves"), ("маленький пучок", "a small tuft of broad pointed leaves")]
_BALL = [("зелёная горошина", "one tiny green ball like a pea, just out of the ground"), ("шарик подрос", "the ball is twice as big, with the first soft cream dots"), ("маленький кактус", "a small round cactus with a few soft ribs"),
         ("первые колючки", "the ribs are clear, short cream-coloured spines sit on them like neat little stars"), ("молодой кактус", "a young round cactus, about a quarter of the final size"), ("чуть больше", "a little bigger, more ribs"),
         ("почти половина", "almost half of the final size, a tiny baby cactus shows at its side"), ("больше половины", "more than half of the final size, the baby cactus is bigger"), ("три четверти", "three quarters of the final size, a second baby cactus on the other side"),
         ("почти взрослый", "almost full-grown, no buds")]
_half, _most = ("первые цветы", "the first two flowers are half open"), ("почти всё цветёт", "most flowers are open, a few buds are left")

# имя: (по-английски, высота в игре, начало роста, лист-образец, [шаги с одиннадцатого по шестнадцатый], урожай, засохшее, [что ещё важно])
DRAW = {
    "kale": ("curly kale", 46, _LEAF, "cabbage", [
        ("взрослая, листья почти ровные", "full-grown: a tall lush rosette of blue-green leaves on a short thick stalk, the leaf edges are only slightly wavy"), ("края завиваются", "the leaf edges begin to curl"),
        ("листья кудрявые", "the leaves are curly, the blue-green colour gets deeper"), ("очень кудрявая", "the leaves are ruffled like lace, a fresh light-green heart opens in the middle"),
        ("первый иней", "the same dense ruffled plant, thin white hoarfrost on some of the curls"),
        ("созрела: кудри в инее", "fully ripe: a big dense fountain of deeply ruffled blue-green leaves with a bright light-green heart, every curl is edged with clean white hoarfrost")],
        "a bunch of curly kale leaves tied with a string", "curly kale, brown ruffled leaves hang down", "It is a leafy cabbage without a head: never draw a round cabbage ball."),
    "sprouts": ("Brussels sprouts", 68, _LEAF, "corn", [
        ("взрослая: стебель и листья", "full-grown: one thick upright pale-green stalk with round blue-green leaves and a crown of leaves on top, nothing else on the stalk"), ("крошечные почки", "tiny pale buds sit in rows along the stalk, between the leaves"),
        ("кочанчики с треть", "the buds have become little round sprouts, a third of their size"), ("наполовину", "the sprouts are half of their size, the lower leaves are gone, so that the stalk can be seen"),
        ("почти готово", "the sprouts are almost full size and sit tightly side by side"),
        ("созрела: стебель в кочанчиках", "fully ripe: the whole stalk is thickly covered from bottom to top with big round bright-green little cabbages, a crown of blue-green leaves on top")],
        "three fresh green Brussels sprouts", "a Brussels sprout stalk with a few shrivelled brown sprouts", "The plant is one tall straight column, like a small tree."),
    "hellebore": ("hellebore, the Christmas rose", 42, _LEAF, "violet", [
        ("взрослый, маленькие бутоны", "full-grown: a low bush of dark green leathery leaves divided into long fingers, small round green buds on short thick stems"), ("бутоны крупнее", "the buds are bigger and stand above the leaves"),
        ("бутоны белеют", "the buds turn creamy white with pink tips"), _half, _most,
        ("расцвёл", "fully ripe: a lush low bush covered with big open snow-white flowers, five round petals with a soft pink blush and a ring of golden stamens in the middle")],
        "one white hellebore flower with golden stamens and a dark green leaf", "hellebore, brown flowers hang down", ""),
    "mandarin": ("mandarin shrub", 54, _LEAF, "pepper", [
        ("бутоны", "full-grown: a small round mandarin shrub with a short trunk and glossy dark green leaves, small white buds"), ("цветёт", "the same shrub in bloom: many small white star-shaped flowers"),
        ("завязь", "the flowers are gone, tiny dark green fruits have set"), ("мандарины зелёные", "the fruits are half of their size and still green"), ("желтеют", "the fruits are almost full size and turn from green to yellow-orange"),
        ("созрели", "fully ripe: the same round shrub covered with many big bright orange mandarins, a little flat at the top")],
        "two bright orange mandarins with a green leaf", "a mandarin shrub with a few wrinkled brown mandarins", ""),
    "ice_rose": ("magical ice rose", 54, _LEAF, "rose", [
        ("взрослый куст", "full-grown: a rose bush with silvery blue-green leaves and pale blue stems, small tight buds"), ("бутоны", "fat closed buds, pale blue like ice"), ("лепестки видны", "the buds show light-blue petals"),
        ("первые розы", "the first two roses are half open"), ("почти всё цветёт", "most roses are open, white frost lies on the petal edges"),
        ("расцвела ледяная роза", "fully ripe: a lush bush of big open roses with light-blue petals like polished ice, white frosted edges, a pale lilac heart and a few tiny white sparkles painted on the petals")],
        "one big light-blue ice rose with frosted petal edges and two silvery leaves", "a magical ice rose that has lost its magic: pale grey-blue drooping stems, a few dull melted petals",
        "It is a plant from a fairy tale: a rose made of ice. The ice is painted opaque, like milky light-blue glass with soft white highlights; nothing is transparent and nothing glows over the background."),
    "snowdrop": ("snowdrop", 38, _BULB, "tulip", [
        ("взрослый, первые стебельки", "full-grown: a dense tuft of narrow bluish-green leaves, the first thin stems with tiny closed buds that point up"), ("бутоны", "white drop-shaped buds, they still point up"), ("бутоны склонились", "the buds are bigger and bend down"),
        ("первые цветы", "the first few buds open like little bells"), _most,
        ("расцвёл", "fully ripe: a lush cushion of many big nodding snow-white snowdrops, each with three long petals and a tiny green mark inside")],
        "a little bunch of white snowdrops", "snowdrops, limp straw-coloured stems and flowers", ""),
    "daffodil": ("daffodil", 52, _BULB, "tulip", [
        ("взрослый, бутоны зелёные", "full-grown: a dense tuft of tall flat blue-green leaves, slim stems with closed green buds"), ("бутоны пожелтели", "the buds are fat and turn yellow"), ("бутоны склонились", "the buds bend to the side, the yellow petals begin to part"), _half, _most,
        ("расцвёл", "fully ripe: a bunch of big open golden-yellow daffodils, six petals around a long ruffled orange-yellow trumpet")],
        "one golden-yellow daffodil with an orange trumpet", "daffodils, crumpled brown flowers hang from bent stems", ""),
    "rhubarb": ("rhubarb", 52, _LEAF, "beet", [
        ("взрослый, стебли зелёные", "full-grown: huge wavy round leaves on thick pale green stalks"), ("стебли розовеют снизу", "the stalks show the first pink at the base"), ("розовые на треть", "the lower third of the stalks is pink, the stalks get thicker"),
        ("наполовину", "the stalks are thick and pink up to the middle"), ("почти готов", "the stalks are pink-red almost up to the leaves"),
        ("созрел", "fully ripe: many thick shiny ruby-red stalks stand in a fan, clearly visible below the huge wavy green leaves")],
        "three thick ruby-red rhubarb stalks tied together", "rhubarb, thin brown stalks lie to the sides under torn leaves", "The harvest is the stalks: there are no roots, no bulbs and no fruits."),
    "ramson": ("wild garlic, ramson", 42, _ROLL, "tulip", [
        ("взрослая, бутоны", "full-grown: a lush tuft of broad smooth bright-green leaves with pointed tips, slim stems with pointed pale buds"), ("бутоны крупнее", "the buds are bigger, like little white-green lanterns"), ("бутоны раскрываются", "the buds open, small white stars peep out"),
        ("первые цветы", "the first two round clusters of white starry flowers are open"), ("почти вся цветёт", "most clusters are open"),
        ("созрела", "fully ripe: a thick fresh tuft of big broad bright-green leaves and many round clusters of white starry flowers above them")],
        "a bunch of broad green wild garlic leaves with one round cluster of white starry flowers", "wild garlic, limp yellow-brown leaves lie flat", ""),
    "cornflower": ("cornflower", 52, _LEAF, "gerbera", [
        ("взрослый, бутоны", "full-grown: a light airy bush of thin branching stems and narrow grey-green leaves, small green buds"), ("бутоны крупнее", "the buds are fat, like tiny cones"), ("синие кончики", "blue tips show from the buds"), _half, _most,
        ("расцвёл", "fully ripe: a lush airy bush of many big cornflowers, bright clear blue with fringed petals and a violet heart")],
        "one blue cornflower with fringed petals and a narrow leaf", "cornflowers, pale straw-coloured heads on dry stems", "The leaves are thin and narrow, not broad."),
    "poppy": ("red poppy", 54, _LEAF, "gerbera", [
        ("взрослый, бутоны висят", "full-grown: a bush of soft toothed light-green leaves, thin stems with nodding oval green buds"), ("бутоны поднялись", "the buds are bigger and lift up"), ("алые щёлочки", "the buds split, a line of scarlet shows in each"),
        ("первые маки", "the first two poppies are half open, the petals are still crumpled"), _most,
        ("расцвёл", "fully ripe: a bunch of big open scarlet poppies, wide silky petals thin as paper, a dark violet-brown heart with a light-green seed crown")],
        "one big scarlet poppy flower", "poppies, a few dry round seed heads on bent brown stems", ""),
    "currant": ("blackcurrant bush", 48, _LEAF, "blackberry", [
        ("бутоны", "full-grown: a round blackcurrant bush with three-lobed leaves, small hanging strings of buds"), ("цветёт", "the same bush in bloom: short hanging strings of tiny cream-pink bells"), ("завязь", "the flowers are gone, hanging strings of tiny green berries have set"),
        ("ягоды зелёные", "the berries are half of their size and still green"), ("ягоды темнеют", "the berries are almost full size and turn red-violet"),
        ("созрела", "fully ripe: many long hanging strings of big shiny blue-black currants, a soft highlight on every berry")],
        "a hanging string of shiny black currants with a green leaf", "a blackcurrant bush with a few wrinkled berries", "The currants are smooth separate round berries that hang one below another like beads on a string, never lumpy like blackberries."),
    "lavender": ("lavender", 50, _LEAF, "asparagus", [
        ("взрослая, колоски зелёные", "full-grown: a round bush of narrow silvery grey-green leaves, thin straight stems with small green spikes"), ("колоски крупнее", "the spikes are longer, with the first hint of violet"), ("колоски сиреневеют", "the spikes are pale violet"),
        ("первые цветы", "a third of the spikes is in bloom"), ("почти вся цветёт", "most spikes are in bloom"),
        ("расцвела", "fully ripe: a dense round cushion of many long thick flower spikes in soft bright violet above the silvery leaves")],
        "a small bunch of violet lavender tied with a cream ribbon", "a lavender bush with grey-brown spikes", ""),
    "turnip": ("giant turnip", 48, _LEAF, "radish", [
        ("листья во всю силу", "full-grown: a big upright tuft of rough lobed green leaves, nothing at the base"), ("показалась макушка", "the small pale-yellow top of one single turnip shows at the base"), ("репка с треть", "the one turnip is a third of its size, pale yellow"),
        ("наполовину", "the turnip is half of its size and lifts the leaves up"), ("почти готова", "the turnip is almost full size, golden yellow"),
        ("выросла большая-пребольшая", "fully ripe: one giant round golden-yellow turnip, shiny and a little flat, wider than the tuft of leaves that sits on its top like a funny hairdo")],
        "one big round golden-yellow turnip with a tuft of green leaves", "a giant turnip, wrinkled and pale brown, its leaves hang down", "This is the huge turnip from the famous Russian fairy tale: there is always exactly ONE turnip, never two or three."),
    "chrysanthemum": ("chrysanthemum bush", 48, _LEAF, "rose", [
        ("взрослая, бутоны", "full-grown: a dense round bush of lobed dark green leaves, many small round green buds"), ("бутоны крупнее", "the buds are bigger, like green buttons"), ("цвет в бутонах", "wine-pink petals show in the buds"), _half, _most,
        ("расцвела", "fully ripe: a lush round bush covered with big fluffy wine-pink chrysanthemums, every flower is a dense ball of very many thin petals")],
        "one big fluffy wine-pink chrysanthemum flower", "a chrysanthemum bush with crumpled brown flowers", "Every flower is a pompon: a dense ball of thin petals that curl inwards, no yellow heart is visible. It must not look like a daisy or a gerbera."),
    "cranberry": ("cranberry shrub", 34, _LEAF, "blueberry", [
        ("бутоны", "full-grown: a low wide cushion of thin arching stems with tiny oval dark green leaves, tiny pink buds"), ("цветёт", "the same low cushion in bloom: tiny pink flowers with petals bent back"), ("завязь", "the flowers are gone, tiny pale green berries have set"),
        ("ягоды зелёные", "the berries are half of their size, pale green with a pink cheek"), ("ягоды краснеют", "the berries are almost full size and turn red"),
        ("созрела", "fully ripe: the low cushion is covered with many big round shiny deep-red cranberries")],
        "a handful of round deep-red cranberries with two tiny leaves", "a low cranberry cushion with a few wrinkled berries", "It stays low and wide, it creeps along the ground, much lower than a normal bush."),
    "garlic": ("garlic", 48, _BULB, "onion", [
        ("листья во всю силу", "full-grown: a fan of long flat pointed blue-green leaves on straight stems, nothing at the base"), ("показались макушки", "the small pale tops of three bulbs show at the base"), ("луковицы с треть", "the bulbs are a third of their size"),
        ("наполовину", "the bulbs are half of their size, creamy white"), ("почти готов", "the bulbs are almost full size, the first violet stripes show, the leaf tips turn yellow"),
        ("созрел", "fully ripe: three big round creamy-white garlic bulbs with violet stripes at the base, the shape of the cloves can be seen")],
        "two creamy-white garlic bulbs with violet stripes", "garlic, yellow-brown leaves lie down, grey papery bulbs", ""),
    # ---- травы, новые овощи и другое: растут круглый год
    "mint": ("mint", 44, _LEAF, "tea", [
        ("взрослая, только листья", "full-grown: a dense round tuft of straight stems with pairs of bright fresh-green toothed leaves, no flowers"), ("молодые верхушки", "the tips of the stems get fresh light-green young leaves"), ("крошечные бутоны", "tiny pale buds sit on top of a few stems"),
        ("первые колоски", "the first small fluffy pale-lilac flower spikes"), ("почти вся цветёт", "most stems carry a small pale-lilac spike"),
        ("созрела", "fully ripe: a lush cushion of big bright-green toothed leaves with clear veins and many small fluffy pale-lilac flower spikes on top")],
        "a bunch of fresh mint sprigs tied with a string", "mint, curled grey-brown leaves on bent stems", "The leaves are the harvest: they stay big, crisp and bright green, the little flowers are only a decoration."),
    "basil": ("purple basil", 46, _LEAF, "eggplant", [
        ("взрослый, только листья", "full-grown: a round bush of big smooth spoon-shaped shiny leaves, no flowers"), ("верхушки растут", "the tips of the stems grow longer, with young lighter leaves"), ("бутоны", "short spikes with tiny green buds rise from the tips"),
        ("первые цветы", "the first tiny white flowers open on the spikes"), ("почти весь цветёт", "most spikes carry tiny white flowers, the leaves are bigger and shinier"),
        ("созрел", "fully ripe: a lush round bush of very big smooth shiny leaves with a few spikes of tiny white flowers on top")],
        "a bunch of purple basil leaves tied with a string", "purple basil, crumpled brown leaves hang down", "Only the first sprouts are green: from step 3 on the leaves are deep aubergine violet with a green shine, never pink. The leaves are the harvest."),
    "dill": ("dill", 60, _LEAF, "asparagus", [
        ("взрослый, пышный", "full-grown: a tall airy bush of feathery blue-green leaves on several slim stems, no flowers"), ("стебли вытянулись", "the stems are taller, with small closed green umbrellas of buds at the tips"), ("зонтики раскрываются", "the umbrellas open, they are pale green"),
        ("первые жёлтые зонтики", "the first umbrellas turn yellow"), ("почти весь цветёт", "most umbrellas are yellow"),
        ("созрел", "fully ripe: a tall lush feathery bush with many round flat golden-yellow flower umbrellas on top")],
        "a bunch of fresh feathery dill with one small yellow umbrella, tied with a string", "dill, dry brown stems with empty umbrellas", "Paint the feathery leaves as soft fluffy bunches, not as single hairs."),
    "cauliflower": ("cauliflower", 44, _LEAF, "broccoli", [
        ("листья во всю силу", "full-grown: a big rosette of broad blue-green leaves, the heart is still closed"), ("показалась головка", "a small creamy-white head shows deep between the leaves"), ("головка с треть", "the white head is a third of its size"),
        ("наполовину", "the head is half of its size, the leaves open wider"), ("почти готова", "the head is almost full size, dense and creamy white"),
        ("созрела", "fully ripe: one big dense round head of creamy-white curls like a cloud, framed by a ring of broad blue-green leaves")],
        "one fresh cauliflower: a creamy-white head in a ring of short green leaves", "cauliflower, limp yellow-brown leaves around a shrunken brown head", ""),
    "artichoke": ("artichoke", 56, _LEAF, "eggplant", [
        ("взрослый, только листья", "full-grown: a wide fountain of long deeply toothed silvery-green leaves, no buds"), ("маленькие бутоны", "thick stems rise from the middle with small tight green buds"), ("бутоны с треть", "the buds are a third of their size, covered with green scales"),
        ("наполовину", "the buds are half of their size and round"), ("почти готов", "the buds are almost full size, the tips of the scales turn violet"),
        ("созрел", "fully ripe: several big round artichokes of thick overlapping green scales with violet tips stand on strong stems above the silvery leaves")],
        "one big green artichoke with violet tips", "an artichoke plant with brown drooping leaves and dry brown heads", ""),
    "physalis": ("physalis, also called Chinese lantern", 52, _LEAF, "pepper", [
        ("бутоны", "full-grown: a bushy plant with soft heart-shaped green leaves, tiny cream buds"), ("цветёт", "the same bush in bloom: small cream-white star-shaped flowers"), ("зелёные фонарики", "the flowers are gone, small green paper lanterns hang under the leaves"),
        ("фонарики растут", "the lanterns are bigger and light green"), ("желтеют", "the lanterns are almost full size and turn yellow-orange"),
        ("созрел: полный куст фонариков", "fully ripe: many big bright orange paper lanterns with soft ribs hang all over the bush")],
        "two orange physalis lanterns, one of them open with a round golden berry inside", "a physalis bush with pale torn lanterns", "The lanterns are closed papery husks with a pointed tip, painted matt orange. They do not glow."),
    "cotton": ("cotton", 54, _LEAF, "pepper", [
        ("бутоны", "full-grown: a bushy plant with three-lobed green leaves on reddish stems, small green buds"), ("цветёт", "the same plant in bloom: big pale-yellow cup-shaped flowers"), ("зелёные коробочки", "the flowers are gone, small green egg-shaped bolls have set"),
        ("коробочки выросли", "the bolls are full size and turn brown"), ("раскрываются", "the first bolls burst, white fluff peeps out"),
        ("созрел", "fully ripe: the whole plant is covered with big fluffy snow-white cotton balls like little clouds")],
        "a branch with two big fluffy white cotton balls", "a cotton plant with bare brown stems and flat dirty-grey tufts", "The cotton balls have a clean soft rounded edge, like small solid clouds: no loose hairs, nothing half-transparent."),
    "pineapple": ("pineapple", 56, _BULB, "cane", [
        ("листья во всю силу", "full-grown: a wide rosette of long stiff pointed grey-green leaves, the heart is reddish, no fruit"), ("цветёт", "a small red cone with tiny violet flowers sits in the heart on a short stem"), ("завязь", "the cone has become a small green pineapple with a tiny tuft of leaves on top"),
        ("ананас наполовину", "the pineapple is half of its size, dark green with clear scales"), ("желтеет", "the pineapple is almost full size, its lower half is yellow"),
        ("созрел", "fully ripe: one big golden-orange pineapple with a crown of green leaves stands upright in the middle of the rosette")],
        "one golden pineapple with a green crown", "a pineapple plant, a limp brown rosette with a small shrivelled fruit in the middle", "There is always exactly ONE pineapple."),
    # ---- цветы на весь год
    "dandelion": ("dandelion", 40, _LEAF, "daisy", [
        ("бутоны", "full-grown: a low rosette of long jagged green leaves, several closed round green buds on short stems"), ("первые жёлтые", "the first two buds are open, fluffy and sunny yellow"), ("весь жёлтый", "the plant is covered with big fluffy sunny-yellow flowers"),
        ("закрылся", "the flowers have closed again, a little white fluff peeps out of their tips"), ("первые пушистые шары", "half of the heads have become round white fluff balls"),
        ("созрел: пушистые шары", "fully ripe: many big perfectly round white fluff balls on straight stems and two late yellow flowers between them")],
        "one round white dandelion clock next to one yellow dandelion flower", "a dandelion with flat brown leaves and bare stems, the fluff is gone", "The fluff balls are painted as solid soft white globes with a clean round edge and a fine star pattern inside: nothing is transparent, no seeds fly away. The harvest is the white fluff of step 16."),
    "peony": ("peony", 50, _LEAF, "rose", [
        ("взрослый, тугие бутоны", "full-grown: a round bush of dark green divided leaves, big tight round buds like green marbles"), ("бутоны розовеют", "the buds are fat and show pale pink stripes"), ("бутоны раскрываются", "the outer petals of the buds open"), _half, _most,
        ("расцвёл", "fully ripe: a lush round bush with many huge ball-shaped flowers of countless soft ruffled petals, pale powder pink outside and creamy in the middle")],
        "one huge pale-pink peony flower with two leaves", "a peony bush with brown crumpled flower balls", "The pink is always pale and warm like powder, never a bright pink."),
    "iris": ("iris", 56, _BULB, "tulip", [
        ("взрослый, бутоны", "full-grown: a fan of flat sword-shaped blue-green leaves, straight stems with slim pointed green buds"), ("бутоны синеют", "the buds show blue-violet tips"), ("бутоны раскрываются", "the buds unroll, the first petals hang down"), _half, _most,
        ("расцвёл", "fully ripe: a bunch of big open irises: three petals stand up, three hang down like velvet tongues, blue-violet with a golden-yellow stripe")],
        "one blue-violet iris flower with a golden stripe", "irises, brown bent leaves and shrivelled flowers", ""),
    "lily": ("lily", 58, _LEAF, "tulip", [
        ("взрослая, бутоны зелёные", "full-grown: several straight stems densely covered with narrow shiny green leaves, long closed green buds on top"), ("бутоны вытянулись", "the buds are long, fat and pale orange"), ("бутоны раскрываются", "the tips of the buds split open"), _half, _most,
        ("расцвела", "fully ripe: a bunch of huge star-shaped lilies, soft apricot-orange with small brown freckles, the petals are bent back, long stamens with brown tips")],
        "one big apricot-orange lily flower with freckles", "lilies, brown stems with hanging withered petals", ""),
    "hydrangea": ("hydrangea", 52, _LEAF, "rose", [
        ("взрослая, бутоны", "full-grown: a round bush of big oval toothed green leaves, flat clusters of tiny green buds"), ("шапки растут", "the clusters are bigger, round and greenish-white"), ("шапки голубеют", "the clusters turn pale blue at the edge"),
        ("первые шапки", "the first two big round flower heads are light blue"), ("почти вся цветёт", "most flower heads are open and round"),
        ("расцвела", "fully ripe: a lush bush covered with huge round balls of many small four-petalled flowers, sky blue with a touch of lilac")],
        "one big round sky-blue hydrangea flower head with two leaves", "a hydrangea bush with brown papery flower balls", ""),
    "cactus": ("round cactus", 44, _BALL, "cabbage", [
        ("взрослый", "full-grown: one big round cactus with soft ribs and two baby cactuses at its sides, no buds"), ("бутоны", "a ring of small woolly buds sits on the top"), ("бутоны крупнее", "the buds are long and coral-coloured"), _half, _most,
        ("расцвёл", "fully ripe: the big round cactus wears a crown of large open coral-peach flowers with yellow hearts, each baby cactus has one flower")],
        "a small round cactus with one coral flower on top, without a pot", "a cactus, shrunken, wrinkled and yellow-brown, leaning to one side", "It has no leaves at all. The spines are short, soft and painted inside the shape, so that the silhouette stays round and smooth."),
    "strelitzia": ("strelitzia, the bird of paradise flower", 64, _ROLL, "tulip", [
        ("взрослая, бутоны", "full-grown: a fan of big upright paddle-shaped grey-green leaves on long stalks, closed green flower beaks on stems between them"), ("клювики выросли", "the beaks are longer, pointed, turned to the side, with a red edge"),
        ("показался хохолок", "a first orange petal peeps out of each beak"), ("первые цветы", "the first two flowers have spread their orange crests"), ("почти вся цветёт", "most flowers have spread their crests"),
        ("расцвела: райские птицы", "fully ripe: a fan of leaves with several big flowers that look like the heads of exotic birds: a green-red beak, a bright orange crest and a blue tongue")],
        "one strelitzia flower with an orange crest and a blue tongue", "a strelitzia with torn brown leaves and drooping grey flowers", "They are flowers, not real birds: no eyes and no feathers."),
    "scarlet": ("Scarlet Flower, the magical flower from an old Russian fairy tale", 56, _LEAF, "rose", [
        ("взрослый, один бутон", "full-grown: a graceful plant with curved velvety dark green leaves with golden veins and one closed green bud on a strong stem in the middle"), ("бутон покраснел", "the bud is fat and shows a scarlet stripe"),
        ("бутон алый", "the bud is big and all scarlet, the tips of its petals part"), ("раскрывается", "the flower is a quarter open"), ("почти раскрылся", "the flower is half open, golden stamens can be seen"),
        ("расцвёл", "fully ripe: one huge open scarlet flower like a bowl of silky petals with golden edges and a golden heart, two small scarlet buds at its sides")],
        "one big open scarlet fairy-tale flower with golden petal edges", "the Scarlet Flower that has lost its magic: a bent brown stem with hanging grey-red petals",
        "It is a plant from a fairy tale: there is always ONE big flower. Its magic is shown only by the golden edges and veins: no glow and no sparkles around it."),
    # ---- ещё цветы, у каждого своё время года
    "poinsettia": ("poinsettia, the Christmas star", 48, _LEAF, "rose", [
        ("взрослая, вся зелёная", "full-grown: a bush of big pointed dark green leaves, tiny yellow-green beads in the middle of the top leaves"), ("верхние листья краснеют по краю", "the top leaves get a red edge"), ("первая красная звезда", "one star of top leaves is red"),
        ("две звезды", "two stars of red leaves"), ("почти вся красная", "most of the top leaves have become red stars"),
        ("созрела: рождественские звёзды", "fully ripe: a lush bush covered with big bright red stars of pointed velvet leaves with tiny yellow beads in the middle, dark green leaves below")],
        "one big red poinsettia star with a green leaf", "a poinsettia with bare stems and a few curled brown leaves", "The red stars are leaves, not round flowers."),
    "cyclamen": ("cyclamen", 40, _LEAF, "violet", [
        ("взрослый, бутоны", "full-grown: a low mound of heart-shaped dark green leaves with a silver pattern, thin stems with nodding pointed buds"), ("бутоны крупнее", "the buds are bigger, twisted like little candles"), ("бутоны порозовели", "the buds turn pale coral"), _half, _most,
        ("расцвёл", "fully ripe: many flowers stand above the silvery leaves like a flock of butterflies: soft coral-peach petals bent straight up, white at the tips")],
        "one coral-peach cyclamen flower and one heart-shaped leaf with a silver pattern", "a cyclamen with limp yellow leaves and brown hanging flowers", ""),
    "crocus": ("crocus", 34, _BULB, "tulip", [
        ("взрослый, бутоны", "full-grown: a low tuft of thin dark green leaves with a white stripe, slim pale buds close to the ground"), ("бутоны крупнее", "the buds are taller and pale lilac"), ("бутоны лиловые", "the buds are fat, violet with darker stripes"), _half, _most,
        ("расцвёл", "fully ripe: a dense low bunch of big open cup-shaped violet crocuses with soft stripes and bright orange hearts")],
        "one violet crocus flower with an orange heart", "crocuses, thin straw-coloured leaves and collapsed brown flowers", ""),
    "forgetmenot": ("forget-me-not", 40, _LEAF, "violet", [
        ("взрослая, бутоны", "full-grown: a soft cushion of small oval light-green leaves, curled sprays of tiny pale buds"), ("бутоны голубеют", "the sprays uncurl, the buds are bigger and pale blue"), ("первые голубые цветы", "a few sky-blue flowers are open"),
        ("цветёт на треть", "a third of the flowers is open"), ("почти вся цветёт", "most flowers are open"),
        ("расцвела", "fully ripe: a dense round cushion covered with many round sky-blue five-petalled flowers with yellow hearts, like a little blue cloud")],
        "a little bunch of sky-blue forget-me-nots with yellow hearts", "forget-me-nots, a flat brown cushion with grey stems", "Draw the flowers bigger than in nature, so that they can be seen from afar."),
    "snapdragon": ("snapdragon", 56, _LEAF, "asparagus", [
        ("взрослый, зелёные колосья", "full-grown: a bush of narrow green leaves with several upright spikes of small green buds"), ("бутоны желтеют", "the lower buds are fat and pale yellow"), ("первые цветы снизу", "the first flowers open at the bottom of the spikes"),
        ("раскрылся наполовину", "the spikes are in bloom up to the middle"), ("почти весь цветёт", "the spikes are in bloom almost to the tips"),
        ("расцвёл", "fully ripe: a lush bunch of thick tall spikes full of puffy two-lipped flowers, sunny yellow with peach-coloured lips")],
        "one spike of yellow and peach snapdragon flowers", "snapdragons, brown spikes with dry round seed cases", "They are flowers: no animal faces, no eyes."),
    "mallow": ("hollyhock, a tall garden mallow", 72, _LEAF, "corn", [
        ("взрослая, бутоны", "full-grown: one tall straight stem with big round lobed green leaves at the bottom and a column of round green buds above"), ("бутоны крупнее", "the buds are fat, the lowest show a peach-coloured tip"), ("первый цветок", "the lowest flower is open"),
        ("цветёт до половины", "the stem is in bloom up to the middle"), ("почти вся цветёт", "the stem is in bloom almost to the top"),
        ("расцвела", "fully ripe: a tall stem covered from bottom to top with big round ruffled flowers, soft peach-pink with a cream heart, a few buds at the very top")],
        "one big round peach-pink mallow flower", "a hollyhock, one tall bent brown stem with dry leaves", "The plant is one tall straight column."),
    "aster": ("aster", 46, _LEAF, "daisy", [
        ("взрослая, бутоны", "full-grown: a round bush of narrow dark green leaves, many small green buds"), ("бутоны крупнее", "the buds are bigger, with a lilac-blue tip"), ("лепестки видны", "thin lilac-blue petals show in the buds"), _half, _most,
        ("расцвела", "fully ripe: a lush round bush covered with big asters: very many thin lilac-blue petals like rays around a golden-yellow heart")],
        "one big lilac-blue aster flower with a golden heart", "an aster bush with brown shaggy flowers", ""),
    "dahlia": ("dahlia", 56, _LEAF, "gerbera", [
        ("взрослый, бутоны", "full-grown: a tall bush of broad dark green leaves on thick stems, round green buds"), ("бутоны крупнее", "the buds are fat and show a dark orange tip"), ("бутоны раскрываются", "the first petals open"), _half, _most,
        ("расцвёл", "fully ripe: a tall bush with several huge round flowers, their broad petals are set in perfect rings like a honeycomb, deep orange-red with golden tips")],
        "one huge orange-red dahlia flower with golden petal tips", "a dahlia bush with dark brown leaves and hanging brown flowers", ""),
}
assert set(DRAW) == set(PLANTS), "у каждого растения из plants.json должен быть лист"

SHEETS, BLOCKS, STAGES = [], [], []


def take():
    """Лист собран общими словами из pictures.py, а номер у него свой: сразу после птиц."""
    s = P.SHEETS.pop()
    s["n"] = BIRDS[-1]["n"] + len(SHEETS) + 1
    s["file"] = f"{s['n']}.png"
    SHEETS.append(s)


def grow(k):
    en, tall, first, like, last, _, _, more = DRAW[k]
    season = PLANTS[k].get("season", "")
    steps = (first if len(first) > 4 else first + P._early[4:]) + last
    assert len(steps) == 16, k
    P.sheet(f"{WHAT[season]}: {PLANTS[k]['name'].lower()}, рост в 16 шагов", "1:1", 4, 4, [(f"crop_{k}_g{i + 1}", ru, text) for i, (ru, text) in enumerate(steps)], f"16 growth steps of one farm plant: {en}.",
            extra=f"PLANT: one and the same {en.split(',')[0]} plant grows from sprouts to the harvest, read like text: left to right, then the next row. Every step is only a little bigger and fuller than the one before, without jumps. From step 5 on it is one lush plant that "
            f"grows from a single spot and keeps the same shape. The ripe harvest of step 16 is big, bright and easy to see from afar; before step 12 there is no harvest at all. {more}{' ' if more else ''}Draw every step large in its cell, even the small sprouts: the game sets the final size. "
            f"Draw only the plant: no soil, no pot, no ground.\n\nREFERENCE: the attached picture {P.pic(f'crop_{like}_g1')} is the same kind of sheet for another plant. Take its brushwork, softness, light, grid and the way the plant grows, but draw the new plant described here with its own leaves and colours.",
            h={f"crop_{k}_g{i + 1}": round(12 + (tall - 12) * g, 1) for i, g in enumerate(P.GROW)}, wmax=84, atlas=f"crop_{k}_{season}" if season else f"crop_{k}", steps=True, show=f"crop_{like}_g1",
            note="Читается как текст: от ростка в левом верхнем углу до урожая в правом нижнем.")
    take()


def yields(title, keys):
    """Урожай и засохшие растения одной группы: до пяти растений в два ряда, восемь в четыре."""
    name = lambda k: PLANTS[k]["name"]
    few = len(keys) < 6
    file = lambda n: "garden_" + (PLANTS[n.removeprefix("item_").removeprefix("crop_").removesuffix("_dry")].get("season") or "all")       # картинки своего времени года не докачиваются в чужое
    P.sheet(f"{title.lower()}: урожай и засохшие", "3:2" if few else "1:1", len(keys) if few else 4, 2 if few else 4, [(f"item_{k}", name(k), DRAW[k][5]) for k in keys] + [(f"crop_{k}_dry", f"{name(k)}, засохло", DRAW[k][6]) for k in keys],
            "farm products and dried-up farm plants.", camera=False,
            extra=f"{'ROW 1' if few else 'ROWS 1 and 2'}: icons of farm products. Every icon is one fresh product seen from the front and slightly from above, big, simple and clearly readable at 40 pixels; all icons have the same visual size. "
            f"{'ROW 2' if few else 'ROWS 3 and 4'}: the plants that give these products, but they were not harvested in time: dead and dried up, drooping, brown and straw-coloured, with a few shrivelled remains of the harvest. Sad but still cute. Every plant grows from a single spot. Draw only the plant: no soil, no pot, no ground.",
            h={f"item_{k}": 56 for k in keys} | {f"crop_{k}_dry": round(DRAW[k][1] * .8) for k in keys}, wmax={f"item_{k}": 56 for k in keys} | {f"crop_{k}_dry": 72 for k in keys}, atlas=file, show="item_radish crop_radish_dry",
            note="Верхний ряд: урожай для склада. Нижний: те же растения, которые не успели собрать." if few else "Два верхних ряда: урожай для склада. Два нижних: те же растения, которые не успели собрать.")
    take()


def build():
    for title, keys in GROUPS:
        keys, first = keys.split(), BIRDS[-1]["n"] + len(SHEETS) + 1
        for k in keys:
            grow(k)
        yields(title, keys)
        likes = sorted({P.num(f"crop_{DRAW[k][3]}_g1") for k in keys} | {P.num("item_radish"), P.num("crop_radish_dry")})
        BLOCKS.append((title.lower(), first, SHEETS[-1]["n"], ", ".join(f"{n:02d}" for n in likes)))
        STAGES.append((title, first, SHEETS[-1]["n"], ", ".join(PLANTS[k]["name"].lower() for k in keys)))


build()
assert sorted(k for _, keys in GROUPS for k in keys.split()) == sorted(PLANTS), "каждое растение должно быть ровно в одной группе"

if __name__ == "__main__":
    import sys
    print(len(SHEETS), "листов", *(f"{a}: {b}-{c} ({d})" for a, b, c, d in STAGES), sep="\n")
    for x in sys.argv[1:]:
        print("\n" + next(s for s in SHEETS if s["n"] == int(x))["prompt"])
