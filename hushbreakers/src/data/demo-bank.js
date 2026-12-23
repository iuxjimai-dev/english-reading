// 示範題庫：依台灣國中程度自行編寫（主題單字＋原創例句），不是任何出版社的課文。
// 格式：#年級|冊別|課次|主題，下面每行 英文|詞性|中文|例句|例句翻譯；句型題以 ? 開頭：?題目|正解|誘答1/誘答2/誘答3|說明
import { cleanItem } from '../shared/bank.js';
const RAW = `
#七年級|七上|L1|家人與外表
family|n.|家庭|I love my family.|我愛我的家人。
teacher|n.|老師|Our teacher is very kind.|我們的老師很親切。
student|n.|學生|He is a new student.|他是新來的學生。
doctor|n.|醫生|My aunt is a doctor.|我的阿姨是醫生。
singer|n.|歌手|She wants to be a singer.|她想當歌手。
farmer|n.|農夫|The farmer has ten cows.|那位農夫有十頭牛。
young|adj.|年輕的|My uncle is still young.|我的叔叔還很年輕。
tall|adj.|高的|Her brother is very tall.|她的哥哥很高。
smart|adj.|聰明的|What a smart dog!|好聰明的狗！
friendly|adj.|友善的|The new neighbor is friendly.|新鄰居很友善。
shy|adj.|害羞的|The little boy is shy.|那個小男孩很害羞。
glasses|n.|眼鏡|I can't read without my glasses.|沒有眼鏡我就看不了書。
?My mom ____ a nurse.|is|am/are/be|主詞是第三人稱單數
?____ they your cousins?|Are|Is/Am/Do|複數主詞的 be 動詞問句
#七年級|七上|L2|學校與文具
backpack|n.|背包|My backpack is under the desk.|我的背包在書桌下面。
notebook|n.|筆記本|Write it in your notebook.|把它寫在你的筆記本裡。
ruler|n.|尺|May I use your ruler?|我可以用你的尺嗎？
scissors|n.|剪刀|Be careful with the scissors.|用剪刀要小心。
library|n.|圖書館|We study in the library.|我們在圖書館讀書。
classroom|n.|教室|The classroom is very quiet.|教室裡很安靜。
playground|n.|操場；遊樂場|Kids run on the playground.|孩子們在操場上跑。
dictionary|n.|字典|Look it up in the dictionary.|在字典裡查查看。
homework|n.|回家作業|I finished my homework early.|我很早就寫完作業。
borrow|v.|借入|Can I borrow your pen?|我可以借你的筆嗎？
answer|v.|回答|Please answer my question.|請回答我的問題。
remember|v.|記得|I can't remember his name.|我不記得他的名字。
?There ____ two maps on the wall.|are|is/am/be|There are＋複數名詞
?Don't ____ in the library.|run|runs/running/to run|祈使句用原形動詞
#七年級|七下|L1|天氣與旅行
sunny|adj.|晴朗的|It is sunny today.|今天天氣晴朗。
umbrella|n.|雨傘|Take an umbrella with you.|帶把傘吧。
mountain|n.|山|We climbed the mountain together.|我們一起爬那座山。
beach|n.|海灘|They walked along the beach.|他們沿著海灘散步。
island|n.|島嶼|Taiwan is a beautiful island.|台灣是座美麗的島。
bridge|n.|橋|The old bridge is very long.|那座舊橋很長。
ticket|n.|票|How much is the ticket?|票多少錢？
suitcase|n.|行李箱|This suitcase is too heavy.|這個行李箱太重了。
airplane|n.|飛機|The airplane leaves at noon.|飛機中午起飛。
weather|n.|天氣|The weather changes quickly here.|這裡天氣變化很快。
visit|v.|拜訪；參觀|We will visit the museum.|我們將參觀博物館。
arrive|v.|抵達|The bus will arrive soon.|公車很快就會到。
?We ____ to Tainan last weekend.|went|go/goes/going|last weekend 用過去式
?It is ____ outside, so take your coat.|cold|colder/coldest/coldly|be 動詞後面接形容詞
#八年級|八上|L1|健康與運動
healthy|adj.|健康的|Fruit keeps you healthy.|水果讓你保持健康。
exercise|v.|運動|My dad exercises every morning.|我爸爸每天早上運動。
medicine|n.|藥|Take the medicine after lunch.|午餐後吃藥。
fever|n.|發燒|She has a high fever.|她發高燒。
headache|n.|頭痛|Loud music gives me a headache.|吵鬧的音樂讓我頭痛。
vegetable|n.|蔬菜|Eat at least one vegetable a day.|一天至少吃一種蔬菜。
muscle|n.|肌肉|Swimming builds every muscle.|游泳鍛鍊每塊肌肉。
tired|adj.|疲倦的|I was tired after the race.|賽跑後我很累。
sleepy|adj.|想睡的|The warm room made me sleepy.|溫暖的房間讓我想睡。
practice|v.|練習|They practice basketball after school.|他們放學後練習籃球。
habit|n.|習慣|Reading is a good habit.|閱讀是好習慣。
stretch|v.|伸展|Stretch your legs before running.|跑步前伸展你的雙腿。
relax|v.|放鬆|Take a deep breath and relax.|深呼吸，放鬆一下。
hospital|n.|醫院|The hospital is near my home.|醫院在我家附近。
?He is ____ than his brother.|stronger|strong/strongest/the strongest|than 前面用比較級
?You ____ drink more water.|should|should to/are/does|助動詞後接原形
#八年級|八上|L3|城市與方向
corner|n.|轉角|The bank is on the corner.|銀行在轉角。
traffic|n.|交通|The traffic is heavy today.|今天交通很繁忙。
subway|n.|地鐵|I take the subway to work.|我搭地鐵上班。
museum|n.|博物館|The museum opens at nine.|博物館九點開門。
temple|n.|寺廟|Many people pray at the temple.|很多人在寺廟祈禱。
factory|n.|工廠|My uncle works in a factory.|我叔叔在工廠工作。
straight|adv.|筆直地|Go straight for two blocks.|直走兩個街區。
across|prep.|橫越|She ran across the street.|她跑過馬路。
between|prep.|在…之間|Sit between Amy and me.|坐在艾咪和我中間。
crowded|adj.|擁擠的|The night market is crowded.|夜市很擁擠。
modern|adj.|現代的|I like this modern building.|我喜歡這棟現代建築。
follow|v.|跟隨|Follow me to the station.|跟我到車站。
cross|v.|穿越|Look both ways before you cross.|穿越前先看兩邊。
lost|adj.|迷路的|We got lost in the city.|我們在城市裡迷路了。
?Turn left ____ the second light.|at|on/in/of|在某個路口用 at
?How do I ____ to the zoo?|get|gets/got/getting|助動詞 do 後接原形
#八年級|八上|L6|夢想與未來
dream|n.|夢想|Never give up your dream.|永遠別放棄你的夢想。
future|n.|未來|What will you do in the future?|你未來要做什麼？
scientist|n.|科學家|The scientist works at night.|那位科學家在晚上工作。
astronaut|n.|太空人|An astronaut needs strong training.|太空人需要紮實的訓練。
engineer|n.|工程師|The engineer fixed the machine.|工程師修好了機器。
robot|n.|機器人|The robot can carry boxes.|那個機器人會搬箱子。
rocket|n.|火箭|The rocket flew into space.|火箭飛進太空。
planet|n.|行星|Earth is our home planet.|地球是我們的家園行星。
invent|v.|發明|I want to invent a flying bike.|我想發明會飛的腳踏車。
success|n.|成功|Hard work leads to success.|努力帶來成功。
brave|adj.|勇敢的|You were brave to speak up.|你勇敢地說出來了。
prepare|v.|準備|We must prepare for the test.|我們必須準備考試。
improve|v.|改善；進步|Practice will improve your English.|練習會讓你的英文進步。
believe|v.|相信|I believe in you.|我相信你。
?I ____ be a pilot one day.|will|am/was/do|未來式 will＋原形
?If it ____ tomorrow, we will stay home.|rains|rain/will rain/rained|if 子句用現在式代替未來
?She is good at ____ stories.|telling|tell/told/tells|介系詞後接動名詞
#八年級|八下|L2|飲食與烹飪
recipe|n.|食譜|This recipe is easy to follow.|這份食譜很好懂。
delicious|adj.|美味的|The soup smells delicious.|湯聞起來很美味。
spicy|adj.|辣的|The noodles are too spicy.|這碗麵太辣了。
sour|adj.|酸的|This lemon is very sour.|這顆檸檬很酸。
boil|v.|煮沸|Boil the water first.|先把水煮沸。
slice|n.|薄片|I ate a slice of pizza.|我吃了一片披薩。
mushroom|n.|蘑菇|There is a mushroom in my soup.|我的湯裡有一朵蘑菇。
dumpling|n.|水餃|Grandma makes the best dumpling.|奶奶做的水餃最棒。
chopsticks|n.|筷子|Do you eat with chopsticks?|你用筷子吃飯嗎？
waste|v.|浪費|Don't waste any food.|不要浪費食物。
taste|v.|嚐起來|The cookies taste great.|這些餅乾吃起來很棒。
dessert|n.|甜點|We had ice cream for dessert.|我們吃冰淇淋當甜點。
order|v.|點餐|Are you ready to order?|你準備好點餐了嗎？
kitchen|n.|廚房|Dad is cooking in the kitchen.|爸爸正在廚房煮菜。
?The soup ____ good.|tastes|taste/tasting/to taste|感官動詞＋形容詞
?How ____ sugar do we need?|much|many/long/often|不可數名詞用 much
#九年級|九上|L2|環境與科技
environment|n.|環境|We must protect the environment.|我們必須保護環境。
pollution|n.|污染|Air pollution is a big problem.|空氣污染是大問題。
recycle|v.|回收|Please recycle these bottles.|請回收這些瓶子。
plastic|n.|塑膠|This bag is made of plastic.|這個袋子是塑膠做的。
energy|n.|能源；活力|The sun gives us energy.|太陽給我們能源。
electricity|n.|電力|Turn it off to save electricity.|關掉它來省電。
temperature|n.|溫度|The temperature drops at night.|晚上溫度下降。
volcano|n.|火山|The volcano is still active.|那座火山仍在活動。
forest|n.|森林|Bears live in this forest.|熊住在這座森林裡。
ocean|n.|海洋|Whales live in the ocean.|鯨魚生活在海洋裡。
protect|v.|保護|Helmets protect your head.|安全帽保護你的頭。
destroy|v.|摧毀|The fire destroyed the house.|大火摧毀了房子。
reduce|v.|減少|We should reduce our trash.|我們應該減少垃圾。
discover|v.|發現|They discover new animals every year.|他們每年都發現新動物。
experiment|n.|實驗|The experiment took three hours.|實驗花了三小時。
technology|n.|科技|Technology makes life easier.|科技讓生活更方便。
?The window was ____ by the wind.|broken|break/broke/breaking|被動語態 be＋過去分詞
?She has lived here ____ 2015.|since|for/in/from|since＋時間點
#九年級|九上|L4|情緒與溝通
nervous|adj.|緊張的|I feel nervous before a speech.|演講前我會緊張。
proud|adj.|驕傲的|Your parents are proud of you.|你的父母以你為榮。
lonely|adj.|孤單的|He felt lonely in the new city.|他在新城市感到孤單。
honest|adj.|誠實的|Thank you for being honest.|謝謝你的誠實。
patient|adj.|有耐心的|Be patient with your brother.|對你弟弟要有耐心。
confident|adj.|有自信的|She looks confident on stage.|她在台上看起來很有自信。
apologize|v.|道歉|You should apologize to her.|你應該向她道歉。
promise|v.|承諾|I promise to call you.|我答應打電話給你。
argue|v.|爭論|Let's not argue about it.|我們別為此爭論。
encourage|v.|鼓勵|Good friends encourage each other.|好朋友會互相鼓勵。
silence|n.|寂靜|The silence made me nervous.|那片寂靜讓我緊張。
voice|n.|聲音；嗓音|I heard a voice outside.|我聽到外面有聲音。
trust|v.|信任|You can trust me.|你可以信任我。
express|v.|表達|Music helps me express myself.|音樂幫助我表達自己。
?I don't know what ____ to her.|to say|say/saying/said|疑問詞＋不定詞
?The story made me ____.|cry|to cry/crying/cried|使役動詞 make＋原形
`;
let meta = {}, n = 0;
export const DEMO_ITEMS = [];
for (const line of RAW.trim().split('\n')) {
  if (line[0] === '#') { const [grade, book, lesson, topic] = line.slice(1).split('|'); meta = { grade, book, lesson, topic }; continue; }
  const c = (line[0] === '?' ? line.slice(1) : line).split('|');
  const r = cleanItem(line[0] === '?' ? { ...meta, kind: 'choice', q: c[0], en: c[1], de: c[2].split('/'), zh: c[3] } : { ...meta, en: c[0], pos: c[1], zh: c[2], ex: c[3], exZh: c[4] });
  if (r.item) DEMO_ITEMS.push({ id: 'd' + (++n), ...r.item }); else console.warn('示範題庫有誤', line, r.error);
}
