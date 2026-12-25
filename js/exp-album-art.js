/* «ألبوم الشخصيات» • original 356 × 252 illustrations. Each plane moves independently. */
(function () {
  'use strict';
  const times = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  const svg = (cls, body) => `<svg class="al-plane ${cls}" viewBox="0 0 356 252" aria-hidden="true" preserveAspectRatio="xMidYMid slice">${body}</svg>`;
  const path = (d, c, a = '') => `<path d="${d}" fill="${c}" ${a}/>`;
  const line = (d, c, w = 1, a = '') => path(d, 'none', `stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${a}`);
  const g = (x, y, s, body, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${body}</g>`;
  const dot = (x, y, r, c, a = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" ${a}/>`;
  const oval = (x, y, rx, ry, c) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`;
  const box = (x, y, w, h, c, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${rx}"/>`;
  const grad = (id, ...colors) => `<linearGradient id="${id}" x2="0" y2="1">${colors.map((c,i) => `<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const spark = (x, y, s, c = '#fff9cc') => g(x, y, s, path('M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10Z', c));
  const star = (x, y, s, c, n = 8) => g(x, y, s, path('M'+times(n*2,i => {
    const r = i % 2 ? n === 5 ? 5.8 : 7.3 : 10;
    return `${(Math.sin(i*Math.PI/n)*r).toFixed(1)} ${(-Math.cos(i*Math.PI/n)*r).toFixed(1)} `;
  })+'Z', c));
  const gem = (x, y, s) => g(x, y, s, star(0,2,1.62,'#b15b3f')+star(0,0,1.6,'#ffbc42')+star(0,0,1.17,'#fff8b3')+dot(0,0,6,'#008e9a')+dot(0,-1,5,'#46e2cf')+dot(-2,-3,1.7,'white'));
  const leaf = (x,y,r,s,c) => g(x,y,s,path('M0 0C-13-6-12-20 0-28C10-21 14-7 0 0',c)+line('M0-1Q-2-11 0-21','#fff6',1.3),r);
  const sprig = (x,y,s,c,r) => g(x,y,s,line('M0 0Q-16-36 2-94M-6-26Q14-34 15-51M-4-45Q-22-57-18-73',c,6)+leaf(2,-88,18,.82,c)+leaf(-16,-67,-27,.8,c)+leaf(13,-49,28,.9,c)+leaf(-4,-17,-42,.95,c),r);
  const coral = (x,y,s,c,r) => g(x,y,s,line('M0 0Q-12-28 0-61M-5-16Q-30-24-28-48M-22-30L-36-35M-4-29Q19-33 15-57M16-43L28-54M-1-53L-12-65M-1-54L4-72',c,7)+line('M-4-6Q-9-27-3-42M-24-31l-3-10M2-55l3-14M13-37l2-11','#fff7',1.8),r);
  const flower = (x,y,s,c) => g(x,y,s,times(5,i => g(0,0,1,oval(0,-6,4.7,6,c),i*72))+dot(0,0,4.5,'#ffbc41')+dot(-1,-1,2,'#fff2a6'));
  const cloud = (x,y,s,c) => g(x,y,s,path('M-54 8q-1-18 22-17q10-34 46-18q11 4 15 19q28-3 27 17q0 7-11 7h-88q-11 0-11-8',c));
  const stars = (n,c) => times(n,i => dot(i*71%354,5+i*i*13%169,.7+i%5/3,c));
  const moon = (x,y,s) => g(x,y,s,dot(0,0,38,'#fff7b51c')+dot(0,0,28,'#fff6b324')+path('M9-21A22 22 0 1 0 19 13Q-10 15 9-21','#fff5c6')+spark(14,-12,.8));
  const pine = (x,y,s,c) => g(x,y,s,box(-3,-29,6,36,'#3b4273')+times(3,i=>g(0,-i*23,1-i*.16,path('M-28-4L0-53L28-4Q0 6-28-4',c)+path('M-23-11L0-53L23-11Q17-6 10-14Q5-3-4-13Q-12-5-14-14Q-20-8-23-11','#edfaff'))));
  const spire = (x,y,s) => g(x,y,s,box(-16,-60,32,64,'#8354a3')+box(-16,-60,10,64,'#b889cf')+path('M-22-59L0-114L22-59Z','#462865')+path('M-22-59L0-114L-6-59Z','#623390')+line('M0-112v-16','#573774',2)+path('M0-128l18 5-18 5Z','#ff917c')+box(-4,-48,8,20,'#ffeb8d',4)+dot(0,-109,4,'#ffce77'));
  const planet = (x,y,s) => g(x,y,s,dot(0,0,24,'#d169a9')+dot(2,-4,21,'#ffab8d')+line('M-16-13Q-1-6 20-10M-14 7Q2 11 18 9','#ffd9a2',4)+line('M-25-6C-55-5-49 4-26 6S64 11 30-5','#f9d58d',4),-25);
  const cactus = (x,y,s) => g(x,y,s,line('M0 2V-79M0-28Q-21-22-21-42V-55M0-43Q19-39 19-55V-68','#196667',15)+line('M-3 0V-80M-22-55V-40M16-65V-52','#54aa81',5)+flower(-19,-64,.65,'#f76c63'));
  const cup = (x,y,s,c) => g(x,y,s,oval(0,3,37,7,'#79493a59')+line('M21-28C50-40 41-4 20-10',c,7)+path('M-28-34H28Q29-2 11 1H-11Q-29 0-28-34',c)+oval(0,-33,28,6,'#ffffff')+oval(0,-32,24,4,'#914939')+star(0,-14,.83,'#ffe784',5));
  const beams = path('M48 0L198 0 15 242-30 247ZM221 0H261L99 238H57ZM303 0H329L182 244H146Z','#fffde12b');
  const land = (fill) => path('M-5 214Q91 192 209 205T371 192V260H-5Z',fill);
  const scatter = times(38,i=>oval(i*47%356,216+i*31%39,i%3+1,.9,i%2?'#fffce485':'#743e6c42'));
  // Far plane, travelling details, near plane. No animated filters or SVG layout.
  const worlds = {
    sea(d, ground) {
      return svg('', beams+times(5,i=>line('M'+(i*89-34)+' 8q22 8 43 0t46 0','#e6ffff60',4))+
        path('M0 83Q28 89 36 130T91 164Q142 176 176 192Q255 168 291 147T356 110V252H0Z','#08417755')+sprig(5,221,1.2,'#074c71',14)+sprig(335,219,1.3,'#08426c',-5))+
        svg('al-swim', times(4,i=>g(277+i*21,45+Math.sin(i*4)*10,.9-i*.13,path('M-8 0Q1-8 7-1L13-5V5L7 1Q-1 8-8 0','#11396780'))))+
        svg('al-wave',sprig(303,216,.86,'#238d86',-10)+sprig(36,219,.72,'#43b9a3',18))+
        svg('',coral(40,219,.86,'#ff776a',-10)+coral(318,216,1.04,'#ff9d73',14)+land(ground)+scatter+
          g(61,235,1,star(0,0,1.67,'#cc5059',5)+star(-1,-2,1.65,'#ff8765',5)+dot(-1,-3,3,'#ffd28f'),19)+
          sprig(-3,273,.73,'#073e5d',25)+sprig(356,264,.67,'#093659',-26)+coral(338,266,.51,'#dc526a',-37))+
        times(2,j=>svg('al-bubble b'+j, times(12,i=>{
          const x=i%2?22+i*19%49+j*15:278+i*29%61-j*6, y=(i*23+137+j*67)%194+30, r=2+i%6;
          return dot(x,y,r,'#fff2','stroke="#dbfbff96"')+dot(x-r*.36,y-r*.45,r*.24,'#fff');
        })));
    },
    grove(d,ground) {
      return svg('', times(9,i=>box(i*47,22+i%4*9,8+i%4*5,200,'#174d763b',6))+beams+
        times(12,i=>dot(i*34-9,(i%4)*9-26,46+i%3*7,d?'#22645d':'#6cac53'))+
        times(12,i=>dot(i*34-9,(i%4)*9-35,41+i%3*7,d?'#28785d':'#9ed660'))+
        path('M-10 0H25Q45 27 82 54Q45 52 29 37Q21 128 53 227H0ZM362 0H325Q340 35 283 64Q310 65 327 52Q335 128 294 229H362Z','#5a4245')+
        line('M6 19Q1 110 29 193M341 42Q347 99 321 189','#996446',7)+
        times(16,i=>dot(i*25-4,199-Math.cos(i*1.2)*18,32,i%2?'#257958':'#3d9855'))+land(ground)+scatter+
        times(7,i=>leaf(i*12,254,i*18-34,2+i%3*.55,i%2?'#0b6255':'#36875a'))+
        sprig(348,267,.88,'#145954',-18)+flower(25,210,1.34,'#fff8d8')+flower(61,237,.95,'#ff8c6c')+flower(315,225,1.35,'#ff9398')+flower(340,200,.8,'#fff5cc'))+
        times(2,j=>svg('al-fall b'+j, times(6,i=>leaf(21+(i*117+j*56)%325,(i*63+j*39)%219,-63+i*58,.38+i%3*.12,i%2?'#ffd359':'#c4e755'))));
    },
    sky(d,ground) {
      return svg('',d?moon(288,48,1):dot(279,54,43,'#fff9d83a')+dot(279,54,30,'#fff8bd'))+
        svg('al-cloud',cloud(80,54,1.14,'#fff9e1ad')+cloud(323,99,.9,'#fff8efb3')+cloud(33,121,.68,'#fff8ef8c'))+
        svg('',times(4,i=>line(`M${230+i*16} ${47+i%2*13}q6-4 10 1q3-8 10-7`,'#294c7e86',2))+
        times(5,i=>line(`M-40 220A123 123 0 0 1 ${175-i*10} 220`,['#ff787d','#ffaf67','#ffe28d','#89dd9c','#99befe'][i],8))+
        times(8,i=>cloud(i*56-8,185+Math.sin(i)*24,1.32,d?'#7383ac':'#ffecdc'))+land(ground)+times(5,i=>cloud(i*105-26,246,1.7,d?'#6d6a9b':'#fffbeb')))+
        svg('al-sail', g(307,129,.86,line('M-12 12l5 22h14l5-22','#523560',2)+box(-8,31,16,11,'#af5840',3)+path('M-8 20C-59-40 59-40 8 20Z','#d94555')+path('M-5 20C-31-38 31-38 5 20Z','#ffce6b')+path('M-2 20C-13-38 13-38 2 20Z','#ff8566')));
    },
    dunes(d,ground) {
      return svg('',d?moon(64,52,1):dot(72,66,55,'#fff9b74a')+dot(72,66,38,'#fff2a1')+line('M8 72h99m-45-10h68','#ffe0a5',5)+line('M254 43h85m-63 9h92','#ffebbe8c',5))+
        svg('al-wind',stars(27,'#fff4a0'))+
        svg('',path('M-5 143L45 98L122 179L264 163L304 84L380 142V254H-5Z',d?'#683d66':'#cb6351')+path('M20 121L45 98L84 139L57 127L49 138L37 115ZM304 84L368 133L305 115Z','#ffae74')+
        path('M-9 138Q100 207 251 159Q318 136 370 155V252H-9Z',d?'#95516b':'#ed8a4e')+
        path('M0 167Q87 139 187 182T365 189V252H0Z',d?'#bd7072':'#ffc268')+cactus(38,210,.92)+cactus(328,216,.69)+land(ground)+scatter+
        times(3,i=>line(`M-5 ${205+i*11}q28 3 56 14M310 ${222+i*9}q21-8 59-9`,'#ffe2a5a3',2))+leaf(69,249,42,1,'#477564')+leaf(68,249,-33,.85,'#68946a'))+
        svg('al-twinkle',times(13,i=>spark(i*73%356,136+i*61%108,.3+i%4*.2,'#fff2a5')));
    },
    space(d,ground) {
      return svg('',stars(82,'#fffde5bc')+moon(53,65,1)+path('M-20 200Q21 139 127 172T380 132V252H-20Z','#453c89'))+
        svg('al-sail',planet(298,58,1.1)+planet(39,167,.51))+
        svg('al-twinkle',times(17,i=>spark(12+i*97%335,16+i*i*13%172,.36+i%4*.17)))+
        svg('al-shoot',line('M110 28l68-34','#bafaff98',2)+spark(110,28,.84))+
        svg('',land(ground)+times(10,i=>g((i*71)%356,218+i*17%37,.45+i%4*.26,oval(0,0,20,7,'#c8c7ff70')+oval(1,-2,20,7,'#40357091')))+
          g(309,215,.84,line('M0 1V-73','#ebe0e1',4)+dot(0,-75,4,'#ffe07b')+path('M0-70Q10-76 22-70T52-70L45-59L52-45Q34-40 22-45T0-45Z','#ff7964')+star(20,-58,1,'#ffeca7',5),12));
    },
    home(d,ground) {
      return svg('',box(0,0,356,195,d?'#554060':'#fcc780')+times(24,i=>box(i*16,0,7,192,'#fff2'))+
        box(32,13,292,164,'#834735',10)+box(37,18,282,154,'#fff0bc',6)+box(44,25,268,140,'transparent',3)+
        path('M44 25H312V165H44Z','var(--al-window)')+(d?stars(18,'#fffa')+moon(261,64,.85):cloud(231,60,.88,'#fffadd')+cloud(91,111,.74,'#fffadd'))+
        box(173,22,10,148,'#fff0bc')+box(43,87,270,9,'#fff0bc')+
        times(8,i=>path(`M${i*46-5} 0h46v23q-21 35-46 0Z`,i%2?'#fff0d2':'#e56757'))+
        box(0,179,356,73,ground)+times(7,i=>line('M0 '+(185+i*12)+'h357','#9b443640',1.4))+
        path('M-2 182L72 250H-2ZM356 182L284 250H356Z','#ffebd0')+cup(44,202,1,'#157279')+
        times(3,i=>g(316-i*3,219-i*14,.96,oval(0,3,30,10,'#a8542c')+oval(0,0,30,10,'#ffbf69')+times(6,k=>dot(-20+k*8,Math.sin(k*14)*5,2.5,'#894536')),i*6-5))+
        flower(56,236,.88,'#ffebce'))+
        svg('al-steam',times(3,i=>line('M'+(29+i*14)+' 154q-10-12 0-24t0-21','#fff6d8dd',4)));
    },
    snow(d,ground) {
      return svg('',moon(278,44,.91)+stars(31,'#fffb')+
        path('M0 142L61 52L128 155L275 76L374 173V234H0Z','#727fc1')+
        path('M17 77L61 52L128 155L75 109L61 118L51 102L22 116L61 52ZM214 109L275 76L327 126L281 105L278 121L254 105L239 115Z','#d9edff')+
        path('M0 170Q101 147 194 170T370 168V260H0Z','#b0ccf7')+pine(26,207,1.28,'#245579')+pine(63,201,.68,'#2a7894')+pine(316,198,1,'#2d7298')+pine(350,219,1.48,'#254873')+land(ground)+
        times(3,i=>oval(13+i*32,250-i*5,51-i*14,21-i*5,'#faffff'))+pine(349,273,.85,'#355a89'))+
        times(2,j=>svg('al-fall b'+j,times(28,i=>dot((i*67+j*9)%356,(i*11+j*47)%262,1+i%4*.52,'#fffbea'))+times(5,i=>g((i*78+j*46)%356,20+(i*61+j*77)%202,.56+i%3*.21,times(3,k=>g(0,0,1,line('M0-9V9M-3-6L0-4L3-6M-3 6L0 4L3 6','#fff',1.5),60*k))))));
    },
    magic(d,ground) {
      return svg('',stars(43,'#fff9deae')+moon(82,54,.85)+cloud(121,101,1.45,'#fce5ff6b')+cloud(315,88,1,'#ffd4ed65')+
        spire(289,190,.83)+spire(327,191,1.21)+spire(354,195,.75)+spire(40,179,.89)+spire(4,174,1.3)+
        path('M-10 146Q119 188 181 198T365 145V263H-10Z','#693da0')+land(ground)+
        times(8,i=>g(i<4?5+16*i:347-16*(i-4),235+i%2*14,.55+(i*17%5)*.15,path('M-12-55L0-76L12-55L10 0H-10Z','#52c2e8')+path('M-12-55L0-76L3-51L-10 0Z','#d6f7ff')+path('M2-50L12-55L10 0H-8Z','#827cf6'),i<4?-23+i*17:25-i*5)))+
        svg('al-wish',times(15,i=>star(14+i*59%342,26+i*13%208,.3+i%4*.18,'#fff0ae',5)))+
        svg('al-twinkle',times(18,i=>spark(i*71%352,5+i*i*131%243,.42+i%3*.31)));
    },
  };

  // Day and night.
  const colors = {
    sea:   ['#64e5d9 #118db6 #15437f #ffdb9f #c78171', '#12678b #143b74 #171d47 #747da7 #413763'],
    grove: ['#80ccb2 #fff092 #359174 #a4cf57 #479653', '#133664 #297169 #183a55 #27896a #144350'],
    sky:   ['#3389dc #78d6fb #ffe0ac #fff9d6 #ffa59a', '#262762 #7160b4 #dd9496 #b696cc #594d93'],
    dunes: ['#eb6654 #ffb05e #ffe19a #f5a346 #c6553c', '#241c56 #874e83 #f28860 #b55965 #562a58'],
    space: ['#201a65 #513e99 #ed86a2 #a19bed #55438b', '#100f34 #2a216d #984886 #7369aa #443560'],
    home:  ['#6fcad8 #b9e3e9 #ffe386 #f3b174 #d98754', '#26335c #364179 #b8617b #c48365 #72414d'],
    snow:  ['#4a5daa #76cbdf #f7f1e8 #ffffff #9ac5ef', '#101546 #2a609a #52c8c3 #b1cffc #6d8ec0'],
    magic: ['#5433a0 #bc66da #ffce98 #c578d4 #6333a4', '#210e50 #5e2f9a #ca66a7 #8c4cb8 #442476'],
  };
  let seq = 0;
  function landscape(world,d,id) {
    const [top,mid,base,a,b] = colors[world][+d].split(' ');
    return `<div class="al-land" style="background:linear-gradient(${top},${mid},${base});--al-window:url(#${id}window)">${
      svg('',`<defs>${grad(id+'sand',a,b)}${grad(id+'window',top,mid,base)}</defs>`)
    }${worlds[world](d,'url(#'+id+'sand)')}</div>`;
  }

  const light = () => `<div class="al-aura"></div>`+svg('al-rays',
    g(178,129,1,times(18,i=>g(0,0,1,path('M-3-10L-11-144H10L3-10Z',i%2?'#ffe99e4f':'#fffcce47'),i*20))));
  function shell(id, face) {
    const top = g(178,195,1,
      path('M-70 6Q-130-60-82-87Q-90-119-55-119Q-42-153-14-144Q0-157 14-144Q42-153 55-119Q90-119 82-87Q130-60 70 6Z',`url(#${id}pearl)`,'stroke="#a64c6b" stroke-width="5"')+
      path('M-67 4Q-126-59-80-84Q-86-114-52-114Q-41-146-13-140Q0-152 13-140Q41-146 52-114Q86-114 80-84Q126-59 67 4Z',`url(#${id}nacre)`,'stroke="#fff5cc" stroke-width="4"')+
      times(7,i=>g(0,8,1,path('M0-2Q-3-69-9-129Q-1-126 8-129Q5-65 0-2','#bd49643b')+line('M-3-11Q-2-73-8-125','#fff6dbca',3)+spark(0,-134,.4),-48+i*16))+
      oval(0,1,85,16,'#a23d67'));
    const bottom = path('M91 194Q109 224 178 224T265 194Q180 208 91 194Z',`url(#${id}pearl)`,'stroke="#ae526a" stroke-width="2"')+
      line('M94 194Q178 214 262 194','#fff4d1',7)+
      times(9,i=>dot(98+i*20,199+Math.sin(Math.PI*i/8)*8,4.4,'#fcb641')+dot(97+i*20,198+Math.sin(Math.PI*i/8)*8,1.8,'#fff7cb'))+gem(178,208,1.15);
    return svg('',`<defs>${grad(id+'pearl','#fff9db','#ffb7a0','#bf5071')}${grad(id+'nacre','#fffbd0','#ffdfc1','#ea8fab')}</defs>`+oval(178,222,101,12,'#37214947'))+
      light()+`<div class="al-shell">${svg('al-lid',top)}
        ${svg('al-clasp',dot(178,166,29,'#ffedba','stroke="#e47954" stroke-width="2"')+dot(178,165,24,'#fffbe4')+gem(178,164,1.32))}
        <div class="al-pearl"></div><div class="al-rise">${face}</div>${svg('al-base',bottom)}
        ${part(spark(178,164,1.8,'#fff')+spark(194,144,.66),'glisten',12,491,fx,'50% 65%')}
        ${scatterUp(i=>dot(0,0,4+i,'#cefaff54',rim('#d7ffff',1.5))+dot(-2,-2,1.6,'white'),476)}</div>`;
  }
  // Prop coordinates match the landscape. Each part is composited as one
  // plane. "closed" pieces are also the art for locked previews. "fx"
  // pieces exist only for the motion. Plain parts stay in the final scene.
  const layer = (body, name, start, ms, state = '', pivot = '50% 80%', vars = '') =>
    `<div class="al-part ${state}" style="--act:al-${name};--cue:${start}ms;--span:${ms}ms;transform-origin:${pivot};${vars}">${body}</div>`;
  const part = (body,...args) => layer(svg('',body),...args);
  const closed = 'al-closed', fx = 'al-fx';
  const lift = (name,delay,ms) => `--lift:al-${name};--delay:${delay}ms;--length:${ms}ms`;
  const rim = (color,w=3) => `stroke="${color}" stroke-width="${w}" stroke-linejoin="round"`;
  const ring = (x,y,r,color,w=3) => dot(x,y,r,'none',rim(color,w));
  const pair = fn => fn(-1)+fn(1);
  const reflect = (side,body) => side < 0 ? body : `<g transform="translate(356 0) scale(-1 1)">${body}</g>`;
  const sideVars = (s,x,y,r) => `--xx:${s*x}%;--yy:${y}%;--turn:${s*r}deg`;
  const shade = (x=178,y=218,rx=92) => oval(x,y,rx,12,'#2e164847');
  const glow = (x,y,r,c) => dot(x,y,r,c+'16')+dot(x,y,r*.74,c+'24')+dot(x,y,r*.5,c+'49');
  const fold = (body,name,s,x,y,r,start,ms,state=closed) =>
    part(reflect(s,body),name,start+(s>0 ? 45 : 0),ms,state || 'al-split','50% 62%',sideVars(s,x,y,r));
  const puff = (x,y,s,c='#fffaf0',shadow='#cabee7') => g(x,y,s,
    path('M-46 15C-70 9-59-24-39-21C-34-47 1-48 11-27C22-35 39-27 40-13C68-14 69 21 45 22Q0 30-46 15',shadow)+
    path('M-47 9C-69 0-56-26-38-23C-34-49 1-50 11-29C24-37 40-28 39-15C65-18 64 13 45 15Q32 18 27 10Q9 24-7 12Q-27 21-34 9Q-40 13-47 9',c)+
    line('M-30-24Q-25-38-10-36M19-24q10-1 12 7','#ffffffb3',4));
  const sparks = (n,x,y,rx,ry,c) => times(n,i => {
    const a = 2*Math.PI*i/n;
    return spark(x+Math.sin(a)*rx*(.82+i%3*.09),y+Math.cos(a)*ry,.32+i%4*.18,c);
  });
  // Little arcs of debris in front of the character. Each plane carries
  // several pieces, so a shower doesn't need a player per speck.
  const scatterUp = (piece, at, distance=1) => pair(s => times(2,j => {
    const x = 178+s*(48+j*39), y = 107+j*40;
    return part(times(5,i => g(x+s*(i*16-29),y+Math.sin(i*2.4+j)*43,.65+i%3*.19,piece(i,j),i*59)),
      'scatter',at+j*76+(s>0?45:0),950+j*245,fx,'50% 64%',sideVars(s,12*distance,36+j*9,22));
  }));
  const paper = i => box(-4,-8,8,16,['#f64972','#ffcf37','#2ebacf','#fffdd3','#9248c4'][i],2)+box(-4,-8,8,5,'#fff6',1);
  const shard = i => path('M0-16L9 4L-5 11L-7-4Z',i%2?'#96edff':'#ecffff',rim('#559ce3',1.5))+path('M0-16L1 3L-5 11L-7-4Z','#ffffffaf');
  const fire = (x,y,s,r=0) => g(x,y,s,path('M0 0C-40-2-25-46-35-55Q-16-49-16-36C-7-58-22-81 8-102C-3-66 21-67 15-39Q28-43 27-64C53-28 29 0 0 0','#f54126')+
    path('M0-2Q-26-7-21-38Q-17-26-9-27Q-16-47 7-74C2-46 29-39 20-14Q17-3 0-2','#ff961b')+
    path('M-2-4Q-18-10-8-33L-4-24Q5-31 3-48Q27-6-2-4','#fff079'),r);
  const emberBed = () => shade(178,222,111)+oval(178,214,103,13,'#e14622')+
    times(19,i=>g(86+i*10,209+Math.sin(i*4.6)*5,1,
      path('M-12 3L-7-8L3-10L12-2L8 8L-8 7Z',i%3?'#632039':'#a53333')+
      path('M-12 3L-7-8L3-10L12-2L2-5Z',i%2?'#ff9c28':'#fc4622')+dot(4,3,1.8,'#ffa34d'),Math.sin(i)*22));
  const ash = (at,n=2) => times(n,j => part(times(24,i=>
    g(58+(i*113+j*29)%240,126+i*19%108,.45+i%4*.22,
      oval(0,0,2.2,4.5,i%2?'#ffaf2d':'#fff682'),i*19)), 'ash',at+j*240,1010+j*127,fx,'50% 80%',sideVars(j%2?1:-1,10,0,12)));

  function grove(p) {
    const bush = path('M179 204Q125 238 86 203Q51 197 68 155Q46 130 78 104Q76 68 115 72Q140 33 174 60Q199 95 183 147Z',p('bush','#cfea63','#4cb457','#136453'),rim('#155946',4))+
      times(10,i => leaf(88+i%4*26+Math.sin(i)*8,126+(i>>2)*41,i%2?-24:37,1.45+i%3*.27,['#25865a','#78c64e','#4cac46','#b7df5a'][i%4]))+
      flower(105,123,.95,'#fffad9')+flower(154,91,1.12,'#ff887d')+flower(143,164,.76,'#ffe999')+flower(76,170,.72,'#ff957c');
    return {
      back: svg('',shade()+oval(178,193,108,25,'#12634f')+oval(178,190,91,17,'#6fd15e')),
      front: layer(pair(s=>fold(bush,'curtain',s,23,23,28,420,700,'')),'rustle',0,488)+
        svg('',pair(s=>reflect(s,leaf(121,222,-57,1.36,'#2f9a51')+leaf(115,224,-4,1.5,'#9cd950')+flower(98,212,1,'#ffcb53'))))+
        scatterUp(i=>leaf(0,5,20,.9,i%2?'#cff265':'#52bc4b'),560),
      pose: lift('step',510,1060),
    };
  }
  function sky() {
    const half = puff(138,136,1.12,'#fffdf1','#b8acea')+puff(130,176,.9)+puff(168,109,.72);
    return {
      back: part(glow(178,115,105,'#ffdf69')+dot(178,115,66,'#fff4b2'),'sun',445,870,'','50% 45%'),
      front: layer(pair(s=>fold(half,'cloudburst',s,26,30,8,440,780,'')),'puff',0,500,'','50% 59%')+
        svg('',puff(178,221,.84,'#fff7ec','#d5c6ea'))+
        scatterUp(i=>puff(0,0,.15+i%3*.04),495),
      pose: lift('float',535,1230),
    };
  }
  function dunes(p, earth=false) {
    const edge = earth?'#63382a':'#a9502b', rimLight = earth?'#ffbd68':'#fff5b8';
    const sand = p('hill',...(earth?['#d39450','#974a32','#512e31']:['#fff69a','#f7ae3a','#db672e']));
    const half = s => path('M178 92C123 89 138 157 62 190Q39 201 71 210Q126 224 178 215'+
      (s<0?'L181 176L159 144L181 135L169 114Z':'L175 176L197 144L175 135L187 114Z'),sand,rim(edge,3))+
      line('M79 189Q125 174 141 133M136 191q14-4 19-14M155 108l7-6',rimLight,4)+
      times(18,i=>oval(96+i*23%61,175+i*17%27,i%3+1,1.2,i%2?edge:rimLight))+
      (earth?leaf(147,115,-43,1.32,'#78cd4a')+leaf(152,112,12,1.23,'#4dac42'):'');
    const crack = 'M178 92L169 114L181 135L159 144L181 176L178 212';
    return {
      back: svg('',shade(178,218,124)),
      front: layer(pair(s=>fold(half(s),'slide',s,14,22,22,534,555,''))+
        part(path('M155 99Q179 83 201 99L201 215H155Z',sand),'seal',248,126,closed)+
        part(line(crack,edge,6)+line(crack,rimLight,2.4),'crack',290,355,fx,'50% 38%'),'quiver',0,630)+
        part(times(3,j=>line('M59 '+(170+j*10)+'C25 220 361 154 284 113',rimLight+'bf',3-j))+
          sparks(16,178,146,121,48,rimLight),'vortex',545,755,fx,'50% 60%')+
        scatterUp(i=>earth?dot(0,0,3+i%4,'#753f24'):spark(0,0,.65,rimLight)+dot(6,4,2,'#dc7028'),510)+
        (earth?svg('',leaf(126,221,-17,1.25,'#79bd4d')+leaf(127,221,38,1.55,'#b2d747')+flower(236,214,1,'#ffda5f')):''),
      pose: earth?lift('sprout',423,970):lift('rise',570,910),
    };
  }
  function space(p) {
    const metal = p('metal','#ebfcff','#9eb3e1','#53639c'), glass = p('glass','#122c65','#5081ca','#85feff');
    const pod = path('M110 189Q75 88 143 60Q178 43 213 60Q281 88 246 189L216 207H140Z',metal,rim('#2f235f',4))+
      pair(s=>reflect(s,path('M109 145Q68 153 77 213L94 213L122 183Z','#ed545c',rim('#582958'))+
        line('M84 196Q82 175 98 166','#ffbe79',4)+box(72,207,28,11,'#403968',4)))+
      ring(178,131,68,'#574888',12)+dot(178,131,62,'#1e114a')+dot(178,131,57,'#261c62')+
      times(10,i=>g(178,131,1,dot(0,-68,2.7,'#fffde2'),i*36));
    const hatch = dot(178,131,61,glass,rim('#9effff',5))+line('M135 114Q146 86 171 85M185 86l8 2','#d2fcff',7)+
      path('M143 164L203 78Q220 83 225 94L166 189Z','#ffffff30')+star(178,135,2.27,'#f8a84c',5)+star(178,132,2.12,'#fff6ac',5);
    return {
      back: svg('',shade(178,219,111))+part(glow(178,206,87,'#66faff')+oval(178,218,103,11,'#c2ffff'),'thrust',0,820,fx),
      front: part(box(125,187,106,27,metal,11)+box(144,195,68,9,'#36446d',4)+times(5,i=>dot(155+i*11,199,3,i%2?'#ffce62':'#76faff')),'dock',0,532),
      behind: layer(svg('',pod)+part(hatch,'hatch',505,625,closed,'50% 27%'),'dock',0,532),
      pose: lift('port',640,900),
    };
  }
  function carton(p,cat=false) {
    const fill = p('box',...(cat?['#ffd095','#da9049','#ba6238']:['#ff8795','#f74261','#b72052']));
    const gold = p('trim','#fff5a0','#ffb836','#df6225'), edge = cat?'#8d472f':'#9d2444';
    const base = box(103,130,150,87,edge,7)+box(106,130,144,83,fill,6)+line('M116 145V203','#fff6',5)+
      (cat ? box(163,129,30,84,'#ffdc92')+line('M225 194V167M216 178L225 167L234 178M212 200H238',edge,3)+
        oval(136,186,9,7,edge)+times(3,i=>dot(127+i*9,175-Math.sin(i*1.6)*4,3.5,edge)) :
        box(161,130,34,83,gold)+line('M166 143V206','#fff4a1',3)+times(4,i=>star(124+i%2*104,158+Math.floor(i/2)*35,1,'#fff5aa',5)));
    const flaps = pair(s=>reflect(s,path('M104 131L67 155H146L178 131Z','#ffd291',rim(edge,3))+line('M87 149H142','#fff5cc',3)));
    const lid = box(94,107,168,39,edge,7)+box(97,108,162,33,fill,6)+box(159,108,38,33,gold)+line('M106 114H246','#ffcfb5',4);
    const bow = path('M179 103C165 40 101 56 119 89Q128 106 179 103Z',gold,rim('#b34529'))+path('M168 97Q124 94 131 79Q145 65 168 97','#c9492b')+
      path('M176 100Q158 133 119 132L130 119L113 110Q149 117 176 100',gold)+line('M126 73Q138 56 159 76','#fff3a0',4);
    return {
      back: svg('',shade())+part(box(105,129,146,71,edge,8),'box-down',cat?673:528,605,'al-down'),
      front: layer(part(base+(cat?flaps:''),'box-down',cat?673:528,605,'al-down')+
        (cat?'':part(lid,'pop-lid',485,700,closed,'50% 46%')+pair(s=>fold(bow,'untie',s,32,-23,80,326,530))+
          part(gem(178,105,1.36),'untie',391,395,closed,'50% 41%',sideVars(1,0,-43,138))),
        'wobble',0,cat?730:540)+
        (cat?'':scatterUp(paper,578)),
      pose: cat?lift('peek-cat',132,1320):lift('rise',537,875),
    };
  }
  function snow(p) {
    const ice = p('ice','#e8ffff','#87e4ff','#4999e0');
    const half = s => path('M178 55H128L101 80V186L128 212H178'+
      (s<0?'L166 179L185 155L158 135L183 108L171 84Z':'L190 179L171 155L198 135L173 108L185 84Z'),ice,rim('#3271b6',3))+
      path('M128 56L142 80L102 99L101 79ZM103 183L136 157L127 211Z','#ebffff')+
      path('M101 100L141 80L103 164ZM128 212L136 157L166 179L178 212Z','#6abde6')+
      line('M116 101V139M128 85l19-9M136 189l12 9','white',4);
    const cracks = 'M178 55L171 84L183 108L158 135L185 155L166 179L178 212M183 108l28-6 17-30M158 135l-29 6-24-21M185 155l22 17 28-6';
    return {
      back: svg('',shade()+oval(178,214,107,11,'#edffff')),
      front: layer(pair(s=>fold(half(s),'shatter',s,39,24,59,555,567))+
        part(box(154,56,48,155,ice)+spark(177,88,1.5,'white'),'seal',200,122,closed)+
        part(line(cracks,'#3089be',7)+line(cracks,'white',3),'crack',205,413,fx,'50% 25%'),'quiver',0,595)+
        scatterUp(shard,535)+svg('',times(8,i=>g(95+24*i,211+Math.cos(i)*4,i%3===0?1.45:.75,shard(i),i*37))),
      pose: lift('rise',574,884),
    };
  }
  function magic(p) {
    const brass = p('gold','#ffe680','#ffc248','#bf5535');
    const lamp = ring(178,58,16,'#ffcf4a',7)+path('M125 102L138 77L165 66H191L218 77L231 102Z',brass,rim('#7b3653'))+
      path('M125 102L139 186H217L231 102Z',p('lamp','#f475cd','#fffbb7','#ab5cff'),rim('#77325e',4))+
      pair(s=>reflect(s,line('M131 101L143 183M153 104L157 181','#ffcf66',6)))+
      box(116,94,124,13,brass,6)+star(178,141,2.25,'#ffb32c',5)+star(178,141,1.63,'#fffcde',5);
    const foot = path('M138 180H218L238 212H118Z',brass,rim('#812755'))+box(109,205,138,15,brass,7)+
      times(7,i=>dot(132+i*15,212,3.2,'#fff2aa'))+gem(178,201,1.12);
    return {
      back: svg('',shade())+part(lamp,'lamp',0,885,closed,'50% 69%'),
      front: svg('',foot)+pair(s=>fold(puff(144,162,.86,'#efb6ff','#a075e0')+
        line('M150 188C262 174 226 118 159 136S82 81 170 74','#ffecfc',7)+spark(121,116,1.48),'smoke',s,13,-36,57,415,996,fx)),
      pose: lift('magic',616,1100),
    };
  }
  // Character-specific props.
  function ghost(p) {
    const linen = p('linen','#ffffff','#e4e4ff','#a59cda');
    const sheet = path('M88 210Q106 185 107 118C108 14 241 16 248 111Q250 171 270 209Q251 194 227 213T188 208Q165 193 143 209T111 207Q104 199 88 210',linen,rim('#8279bb',3))+
      path('M110 206Q126 180 139 116Q131 182 143 209Q122 226 110 206M189 208Q204 183 201 144Q217 186 212 219L192 211M229 211Q239 180 226 127Q247 171 251 201Z','#9989d493')+
      line('M123 131Q117 82 158 69M168 67l7-1M155 187Q166 155 161 121','white',7)+
      g(212,119,1,box(-16,-18,32,36,'#efb5df',4)+path('M-12-14H12V14H-12Z','none',rim('#915794',2)+' stroke-dasharray="4 4"')+star(0,0,.96,'#fff9d2',5),14);
    return {
      back: svg('',shade(178,220,76)+oval(178,216,65,8,'#b8b5ff'))+
        part(pair(s=>reflect(s,line('M64 199Q88 158 91 109M69 139Q83 109 76 93','#b1f5ff',3)+spark(76,104,1.2))),'mist',584,860,fx),
      front: part(sheet,'sheet',0,1370,closed,'50% 42%')+
        svg('',puff(102,219,.41,'#d5cdff','#8b86d4')+puff(246,217,.45,'#dbcaff','#8b86d4')),
      pose: lift('boo',530,1500),
    };
  }
  function butterfly(p) {
    const twig = line('M69-8Q118 49 215 30L277 13M169 31L200 11','#663647',11)+
      line('M98 13Q142 46 213 27L269 12','#bd7753',4)+leaf(132,29,-64,1.5,'#4d9c43')+
      leaf(222,28,66,1.58,'#77bf34')+leaf(244,22,126,1.5,'#28874d')+flower(245,21,.87,'#ffde77')+
      line('M178 35V74','#fff9c7',4);
    const half = path('M178 65C130 76 124 167 178 198L171 153L185 131L170 104Z',p('silk','#ecff90','#86d752','#288653'),rim('#276749'))+
      line('M150 96L170 104M142 126L173 118M145 149L174 139M157 171L172 164','#fffdaf',5)+dot(163,89,4,'#fff8bb')+dot(157,136,3,'white');
    return {
      back: svg('',twig+shade(178,222,68))+layer(pair(s=>fold(half,'split-silk',s,17,-12,55,516,843)),'swing',0,630,'','50% 16%'),
      front: scatterUp(i=>i%2?flower(0,0,.55,'#fff9ec'):leaf(0,0,32,.68,'#ffe975'),640),
      pose: lift('wings',590,1615),
    };
  }
  function egg(p,kind) {
    const hot = kind === 'dragon', hatch = kind === 'hatchling';
    const stroke = hot?'#522549':'#b36a42', shell = p('egg',...(hot?['#4e9d89','#12665f','#18233a']:['#fffcd8','#ffdfa6','#efa353']));
    const zig = 'M113 142L135 126L154 145L180 117L201 143L221 128L243 142';
    const top = path(zig+'C238 49 172 19 133 81Q116 105 113 142Z',shell,rim(stroke,4))+
      (hot?times(3,j=>times(3+(j?1:0),i=>g(153+i*25-(j?1:0)*12,82+j*17,1,
        path('M-12 0Q0 25 12 0L0-6Z',i%2?'#264361':'#368075')+line('M-12 0Q0 22 12 0','#9bcc75',2)))):
        dot(178,79,9,'#ffc978')+dot(206,92,5,'#f2a55c')+dot(151,106,6,'#f4ba77'))+
      line('M130 117Q137 87 161 73','#fff9cd96',6);
    const bottom = path(zig+'C247 246 106 246 113 142Z',shell,rim(stroke,4))+
      (hot?times(5,i=>line('M'+(122+i*22)+' 154q9 19 20 0','#6dbf8f',4)):
        dot(206,168,11,'#e49c5d')+dot(181,191,6,'#e7ad5e')+dot(146,174,5,'#e79b5e'));
    const fissure = line(zig,hot?'#ff5221':'#97452f',hot?9:5)+line(zig,'#fffab3',hot?4:2)+
      line('M180 117L174 95L188 83M201 143L193 154L196 167',hot?'#ffbe31':'#c88052',3);
    return {
      back: hot?svg('',emberBed())+ash(60,3):svg('',shade(178,215,85)+oval(178,211,89,12,'#b56639')+
        times(12,i=>line('M'+(97+i*13)+' 208l18 9',i%2?'#fcce64':'#ea904c',5))),
      front: layer(part(bottom,'egg-base',575,605,hatch?closed:'al-low')+
        part(top,'egg-cap',549,815,closed,'50% 41%')+part(fissure,'fissure',260,379,fx,'50% 53%'),
        'wobble',0,606)+
        (hot?part(pair(s=>reflect(s,fire(128,215,.99,-20)+fire(92,211,.59,-33)))+fire(178,224,1.4),'ignite',541,690,fx)+ash(611):
          scatterUp(i=>path('M-5-9L8 0L-2 8Z',i%2?'#fff9d7':'#ffc76a',rim('#ce7c47',1)),541)),
      pose: lift(hot?'beast':'chirp',566,1054),
    };
  }
  function rocket(p) {
    const tower = box(77,71,29,140,'#564878',3)+times(5,i=>line('M79 '+(78+i*26)+'l24 20h-24l24-20','#b6c1ec',3))+
      box(72,61,40,14,'#d55256',3)+dot(92,55,6,'#ffbc66')+line('M93 88H157V113H100','#a6c7ed',6);
    return {
      back: svg('',shade()+box(76,196,205,22,'#534579',7)+box(75,196,206,7,'#c8d9f6',3)+
        times(10,i=>path('M'+(85+i*19)+' 205h9l-6 9h-9Z','#f2bd4e')))+
        part(tower,'gantry',338,790,closed,'26% 80%')+
        part(path('M176 171Q121 186 57 272L111 262Q128 221 196 184Z',p('exhaust','#fffdd1','#ffbe46','#ff4e39'))+
          line('M91 249Q127 194 176 179','#fffdd4',10),'exhaust',369,1280,fx,'49% 69%'),
      front: pair(s=>fold(puff(130,210,.99)+puff(90,210,.76)+puff(169,188,.76),'blast',s,21,12,12,65,1150,fx))+
        svg('',puff(88,224,.54)+puff(249,227,.6))+ash(481),
      pose: lift('blastoff',0,1455),
    };
  }
  function ufo(p) {
    const beam = path('M148 0H208L269 215Q178 241 87 215Z',p('beam','#77e8ff','#75ffe1ce','#baffc983'))+
      line('M148 0L88 215M208 0L268 215','#b7ffff',2)+oval(178,215,91,13,'#67ebdf')+oval(178,215,82,10,'#cefff0');
    return {
      back: part(beam,'beam',80,1250,'al-beam','50% 0%')+
        part(times(4,i=>oval(178,78+i*39,46+i*10,8,'#e6fff87a')+oval(178,76+i*39,43+i*10,6,'#43eac9')),'scan',294,963,fx),
      front: part(sparks(15,178,158,86,64,'#cbffec'),'scan',387,1311,fx),
      pose: lift('hover',438,1400),
    };
  }
  function penguin(p) {
    const ramp = path('M-5 57Q53 166 156 191Q241 204 365 185V222Q87 262-5 109Z',p('ramp','#f6ffff','#95d8fa','#7699dd'),rim('#e4faff',4))+
      line('M0 91Q61 187 135 196T370 198','#c7f6ff',4);
    return {
      back: svg('',ramp+shade(178,207,79)),
      front: part(puff(86,185,.67)+puff(123,203,.54)+puff(73,193,.35),'powder',447,833,fx,'34% 72%')+
        scatterUp(i=>dot(0,0,i+1.5,'#f5ffff'),696)+svg('',puff(254,218,.42)+puff(105,223,.38)),
      pose: lift('skate',0,1570),
    };
  }
  function robot(p) {
    const metal = p('steel','#e5f5fa','#a2c7e1','#55639b');
    const ear = box(96,109,28,48,'#452c54',9)+box(99,112,22,41,'#fe493f',8)+box(101,115,11,30,'#ff9673',5);
    const panel = box(115,79,126,106,'#434773',16)+box(119,83,118,98,metal,14)+box(127,99,102,51,'#2a3864',19)+
      pair(s=>reflect(s,ring(151,124,11,'#80ffec',5)+dot(151,124,5,'#fff')))+box(150,158,56,10,'#364870',3)+
      times(6,i=>box(153+i*9,160,5,6,'#eafffc',1));
    return {
      back: svg('',shade()+box(88,193,180,25,metal,9)+box(103,200,150,10,'#37305d',5)+times(11,i=>dot(115+i*12.5,205,3,i%3?'#28dadd':'#ffbb58'))),
      front: part(panel,'assemble',0,1049,closed,'50% 53%',sideVars(-1,0,52,-15))+
        pair(s=>fold(ear,'assemble',s,39,-8,72,159,866))+
        part(box(173,55,10,25,metal)+dot(178,53,11,'#ff514b')+dot(175,50,4,'#ffda92'),'assemble',401,674,closed,'50% 30%',sideVars(1,0,-48,24))+
        part(pair(s=>reflect(s,line('M109 122L83 98L87 114L60 107','#82faff',5)+spark(90,165,1.51))),'ignite',740,580,fx),
      pose: lift('online',808,795),
    };
  }
  // Legendary reveals. The phoenix has a fixed Noto frame. Its moving
  // mantle, ember trail and wing strokes are separate from that drawing.
  function phoenix(p,d) {
    const egg = path('M178 65C139 65 95 201 178 201C261 201 217 65 178 65',p('cinder','#ffaa37','#e73820','#7b1933','#361234'),rim('#ffb134',4))+
      path('M148 109Q153 97 169 80Q152 111 169 113Q191 101 181 75Q231 145 193 159Q200 126 181 131Q162 142 159 174Q134 141 148 109','#ffb129a6')+
      line('M150 117Q155 92 170 82','#fff4af',5)+spark(161,97,.86);
    const cracks = 'M181 68L174 99L192 108L171 132L186 149L163 173L179 198M171 132L153 128L135 152M186 149L213 138L221 126M163 173L139 178';
    const mantle = path('M176 163Q104 191 60 141Q83 155 91 142Q38 137 30 78Q60 107 70 94Q43 72 56 27Q104 75 129 82L178 157Z',
      p('plume','#ffc32d','#ff6820','#e7272f','#982042'),rim('#ffb233',2.5))+
      path('M169 156Q103 166 80 149Q104 157 124 141Q65 135 50 103Q109 139 126 122Q89 108 68 55Q113 100 144 100Z','#ffab1f')+
      line('M154 143Q119 147 101 137M123 113Q91 93 82 72M97 128Q70 123 57 110','#fff291',4)+
      spark(71,87,1.1)+spark(100,142,.67);
    const wing = pair(s=>part(reflect(s,mantle),'plume',754+(s>0?49:0),1930,'al-born','50% 64%',sideVars(s,0,0,24)));
    const blaze = pair(s=>reflect(s,fire(123,222,.93,-31)+fire(90,216,.7,-50)))+fire(179,213,1.25);
    const ribbon = path('M116 126C6 56 139 6 247 47C386 99 263 216 158 175Q285 186 294 117C304 62 189 12 101 64Q54 90 116 126Z',
      p('ribbon','#fff48b','#ff9825','#fc4622'))+
      line('M232 48C334 81 324 152 214 177','#ffed70',3)+sparks(18,177,107,135,78,'#ffca54');
    return {
      back: part(box(0,0,356,252,d?'#180d2d':'#270f37')+stars(41,'#ffcb6987')+
        glow(178,160,132,'#ff6021')+glow(178,180,98,'#ff6718'),'nightfall',0,2050,closed)+
        part(box(0,0,356,252,p('dawn','#3b1150','#c1323b','#ff9928'))+stars(35,'#ffeb99')+
          glow(178,143,119,'#ffdb5d'),'dawn',710,1270,'al-dawn')+
        svg('',emberBed())+ash(0,4)+
        layer(svg('',egg)+part(line(cracks,'#ff4118',10)+line(cracks,'#fff883',4)+spark(172,132,1.72),'ember',252,635,fx,'50% 54%'),'rebirth',0,1045,closed)+
        part(blaze,'firestorm',555,1265,fx)+wing+part(ribbon,'loop',920,1030,fx,'50% 44%'),
      front: ash(976,4)+part(emberBed()+pair(s=>reflect(s,fire(104,218,.39,-25)+fire(131,222,.34,-12))),'flick',562,1930)+
        part(sparks(17,178,121,140,100,'#fff9bd'),'sun',1700,1190,'al-born','50% 50%'),
      pose: lift('soar',744,2065),
    };
  }
  function pulse(at) {
    return times(2,i=>part(ring(178,130,81,'#ffe469',4)+ring(178,130,76,'#fff8be',1)+
      sparks(12,178,130,83,83,'#fff9ba'),'pulse',at+i*184,838,fx,'50% 52%'));
  }
  function crown(p) {
    const velvet = path('M65 179Q74 162 114 171Q182 183 243 171Q285 163 291 179Q299 205 276 220Q178 235 80 220Q57 203 65 179Z',
      p('velvet','#fc586d','#b41953','#590d42'),rim('#681742'))+
      line('M65 192Q178 219 291 192','#ffce5c',5)+line('M79 182L105 185M246 184L272 181','#ff8885',4)+
      pair(s=>reflect(s,line('M68 189Q61 197 58 217','#ffbf41',4)+dot(60,206,7,'#ffd363')+
        path('M54 211L45 229Q52 235 69 232L65 211Z','#ffbc36')+line('M58 215L55 228','#fff599',3)))+gem(178,211,1.12);
    return {
      back: svg('',shade(178,222,127))+part(velvet,'velvet',0,1950)+pulse(1350),
      front: part(sparks(9,178,98,89,62,'#fff9a1'),'glisten',1440,901,fx,'50% 40%'),
      pose: lift('coronate',0,2140),
    };
  }
  function diamond(p) {
    // Six facets interlock at the Noto diamond's rest position.
    const facets = [
      ['112 109 135 81 160 114 153 145','#78ddff',-1,-1],['135 81 159 68 201 68 222 81 177 105 160 114','#a8e6ff',0,-1],
      ['222 81 244 109 198 145 177 105','#1894dd',1,-1],['112 109 153 145 178 187','#2276ed',-1,1],
      ['153 145 160 114 177 105 198 145 178 187','#ccfbff',0,1],['198 145 244 109 178 187','#469bf1',1,1],
    ];
    return {
      back: svg('',shade()+oval(178,208,80,12,'#ffbc2b')+oval(178,205,73,9,'#fff9ad')+
        oval(178,205,64,7,'#70368e'))+pulse(1227),
      front: facets.map(([points,color,x,y],i)=>part(path('M'+points+'Z',color,rim('#ecffff',1.6)),
        'facet',89+i*69,1250-i*69,closed,'50% 53%',sideVars(x,44,y*56,138))).join('')+
        part(spark(221,90,2.6,'white')+spark(202,74,.92),'glisten',1490,962,fx,'62% 36%')+
        part(path('M111 109L138 81L201 66L244 109L178 188Z','#fff9'),'glaze',1280,830,fx,'50% 47%'),
      pose: lift('jewel',1120,1229),
    };
  }
  function orb(p) {
    const ball = p('ball','#9882ff','#6830b8','#39155f');
    const haze = puff(178,119,.93,'#ad75ed','#8949d1')+path('M121 117Q133 140 176 119Q216 95 237 128Q209 116 194 141Q142 174 121 117','#ebb0ff')+
      sparks(9,178,113,49,42,'#fff4ec');
    return {
      back: svg('',shade()+oval(178,207,79,14,'#9c5526')+oval(178,203,79,14,'#ffcb57')+oval(178,199,71,12,'#833950'))+pulse(1485),
      front: layer(svg('',dot(178,117,68,ball,rim('#ffe389',4))+oval(178,189,46,11,'#bb703d'))+
        part(haze,'whirl',0,1460,'','50% 46%')+svg('',line('M125 105Q133 76 161 66','#fff9f8',7)+spark(215,90,1.35)),'clear',0,1650,closed,'50% 46%'),
      pose: lift('crystal',1075,1300),
    };
  }
  function cap(p) {
    const book = (c,edge) => box(-82,-18,164,19,c,6)+box(-73,-15,151,12,'#ffedbe',3)+line('M-65-9H65','#d19962',1.6)+
      box(-86,-18,30,19,edge,4)+line('M-79-14v11M-64-14v11','#ffcf69',2);
    const page = i => box(-7,-10,14,20,i%2?'#ffeda8':'#fffaf0',2)+path('M1-10L7-4H1Z','#f4934f')+
      line('M-4-1h8M-4 3h5','#c28040',1.4);
    return {
      back: svg('',shade(178,222,103))+part(g(176,222,1.08,book('#172867','#3945a4'))+
        g(181,202,.88,book('#0d817d','#49c9a5'),-4),'velvet',203,1936)+pulse(1510),
      front: scatterUp(page,860,1.4)+scatterUp(paper,1510,1.3),
      pose: lift('toss',0,2195),
    };
  }
  // A spark rises from the spine, then the stars connect around the idea.
  function brain(p) {
    const paper = p('pages','#fffdf1','#ffedb6','#ffbc52');
    const book = pair(s=>reflect(s,
      path('M178 198Q149 176 93 183L74 213Q131 210 178 229Z','#51226c',rim('#351542',4))+
      line('M76 211Q131 208 178 226','#ffba37',5)+
      path('M178 191Q148 168 100 176L84 207Q142 201 178 220Z',paper,rim('#bf6741',2))+
      path('M178 191Q144 165 105 173L92 198Q146 194 178 214Z','#fffadc',rim('#f1b54a',2))+
      line('M107 181Q136 176 162 190M104 188Q132 184 153 192','#e1a361',2.5)))+
      gem(178,218,.83);
    // Two lines run up from the pages and meet at the top on the haptic.
    const point = (x,y,i) => `<g class="al-node" style="--at:${970+i*190}ms">`+
      dot(x,y,6,'#ffbd38',rim('#e68728',1.5))+spark(x,y,i%2?1.45:.95,'#fffbe3')+'</g>';
    const constellation = pair(s=>reflect(s,
      line('M77 149L92 97L130 55L178 39','#fff5af',2.5,'class="al-trace" pathLength="1"')+
      point(77,149,0)+point(92,97,1)+point(130,55,2)))+point(178,39,3);
    return {
      back: svg('',shade(178,225,108))+pulse(1460),
      behind: part(book,'velvet',62,2020)+
        part(glow(178,151,52,'#ffbd24')+star(178,151,2.8,'#ffcf4c')+spark(178,151,2.2),'idea',0,1180,closed,'50% 60%')+
        svg('al-born',constellation),
      front: part(sparks(12,178,124,121,86,'#fffad2'),'glisten',1540,1140,fx,'50% 49%'),
      pose: lift('magic',945,1150),
    };
  }
  const props = { grove,sky,dunes:p=>dunes(p),space,home:p=>carton(p),snow,magic,ghost,butterfly,
    hatchling:p=>egg(p,'hatchling'),chick:p=>egg(p,'chick'),dragon:p=>egg(p,'dragon'),
    rocket,ufo,cat:p=>carton(p,true),mushroom:p=>dunes(p,true),penguin,robot,
    phoenix,crown,diamond,orb,cap,brain };
  function illustration(id,kind,face,d) {
    if (kind === 'sea') return shell(id,face);
    let defs = '';
    const paint = (key,...colors) => {
      defs += grad(id+key,...colors);
      return 'url(#'+id+key+')';
    };
    const {back,behind='',front,pose} = props[kind](paint,d);
    return svg('','<defs>'+defs+'</defs>')+back+light()+behind+
      `<div class="al-stage"><div class="al-rise" style="${pose}">${face}</div></div>`+front;
  }
  const glitter = () => [[78,75,1.28],[112,40,.87],[254,60,1.4],[296,123,.8],[73,161,1],[241,218,.79],[163,25,.76],[303,75,.67],[49,107,.61],[279,195,.75],[125,228,.63],[225,32,.51]].map(([x,y,s],i)=>
    `<i class="al-spark" style="left:${x/3.56}%;top:${y/2.52}%;--x:${(178-x)*.75}px;--y:${(164-y)*.7}px;--k:${s};--lag:${i%5*54}ms"></i>`).join('');
  window.A.AlbumArt = (c, locked) => {
    const {world, e, kind} = c;
    const d = document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme:dark)').matches);
    const id = 'al'+(++seq);
    const land = landscape(world,d,id);
    const face = locked ? '' : `<i class="lot al-face">${kind === 'phoenix' ? '🔥' : e}</i>`;
    const picture = land+illustration(id,kind,face,d);
    return `<div class="al-scene ${d?'al-night':''} ${locked?'al-shut':''}" aria-hidden="true">
      ${picture}
      ${locked ? '' : glitter()}<i class="al-flare"></i></div>`;
  };
})();
