import makeWASocket, { useMultiFileAuthState, DisconnectReason, downloadMediaMessage } from '@whiskeysockets/baileys'
import pino from 'pino'
import readline from 'readline'
import fs from 'fs'
import sharp from 'sharp'
import http from 'http'
http.createServer((req,res)=>res.end('ok')).listen(process.env.PORT||3000)
import crypto from 'crypto'

const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
const ask = q => Promise.resolve(process.env.NUMERO_BOT)
const pick = a => a[Math.floor(Math.random() * a.length)]
const rand = (min, max) => min + Math.floor(Math.random() * (max - min + 1))
const tag = id => '@' + id.split('@')[0]

// ================= DATABASE =================
let db = { utenti: {}, gruppi: {} }
if (fs.existsSync('db.json')) db = JSON.parse(fs.readFileSync('db.json'))
const salva = () => fs.writeFileSync('db.json', JSON.stringify(db, null, 2))
function utente(id) {
  if (!db.utenti[id]) db.utenti[id] = { punti:100, banca:0, xp:0, livello:1, vittorie:0, ultimoDaily:0, ultimoLavoro:0, inventario:[], warn:0, clan:null, pet:null }
  return db.utenti[id]
}
function gruppo(id) {
  if (!db.gruppi[id]) db.gruppi[id] = { antilink:false, benvenuto:true, antispam:true }
  return db.gruppi[id]
}

// ================= STATI GIOCHI =================
const numeroSegreto = new Map(), quizAttivi = new Map(), trisPartite = new Map()
const impiccatoPartite = new Map(), blackjackPartite = new Map(), matematicaAttiva = new Map()
const bandieraAttiva = new Map(), spam = new Map(), cooldown = new Map()
function aspetta(id, comando, secondi) {
  const chiave = id + comando, ultimo = cooldown.get(chiave) || 0
  const resta = Math.ceil((secondi*1000 - (Date.now()-ultimo))/1000)
  if (resta > 0) return resta
  cooldown.set(chiave, Date.now()); return 0
}

// ================= DATI =================
const parole = ['whatsapp','computer','telefono','calcio','pizza','scuola','amicizia','estate','musica','gruppo']
const lavori = [['🍕 Hai consegnato pizze',40,90],['🚗 Hai fatto il tassista',50,120],['💻 Hai programmato un sito',80,200],['🎮 Hai vinto un torneo',60,180],['🛒 Hai lavorato al supermercato',35,80],['📦 Hai consegnato pacchi',45,100]]
const negozio = { corona:{nome:'👑 Corona',prezzo:500}, diamante:{nome:'💎 Diamante',prezzo:1000}, auto:{nome:'🚗 Auto sportiva',prezzo:3000}, casa:{nome:'🏠 Casa',prezzo:10000}, razzo:{nome:'🚀 Razzo',prezzo:50000} }
const quiz = [
  {d:'Quanti minuti ci sono in 2 ore?',r:'120'},{d:'Capitale della Francia?',r:'parigi'},
  {d:'Quanti lati ha un esagono?',r:'6'},{d:'Pianeta più vicino al Sole?',r:'mercurio'},
  {d:'Quanto fa 15 x 4?',r:'60'},{d:'Quante zampe ha un ragno?',r:'8'},
  {d:'Capitale del Giappone?',r:'tokyo'},{d:'Quanti colori ha l arcobaleno?',r:'7'}
]
const bandiere = [{e:'🇮🇹',r:'italia'},{e:'🇫🇷',r:'francia'},{e:'🇪🇸',r:'spagna'},{e:'🇩🇪',r:'germania'},{e:'🇯🇵',r:'giappone'},{e:'🇧🇷',r:'brasile'},{e:'🇺🇸',r:'america'},{e:'🇬🇧',r:'inghilterra'},{e:'🇦🇷',r:'argentina'}]
const barzellette = ['Perché il computer è andato dal dottore? Aveva un virus! 💻','Perché i libri di matematica sono tristi? Hanno troppi problemi 📚','Cosa dice un semaforo all altro? Non guardarmi, mi sto cambiando 🚦']
const frasi = ['💪 Non mollare.','🔥 La fame batte il talento.','🚀 Fai oggi quello che gli altri rimandano.','👑 Calma e classe.']
const verita = ['Qual è la cosa più imbarazzante che hai fatto a scuola?','Qual è il tuo cibo preferito?','Se vincessi 1 milione, prima cosa che compri?','Qual è la tua paura più stupida?','Chi è il più divertente del gruppo?']
const sfide = ['Manda un vocale cantando 🎤','Scrivi il tuo nome a occhi chiusi','Fai 10 flessioni e scrivi FATTO 💪','Manda l ultima foto della galleria 📸','Parla in rima per 3 messaggi']
const oroscopo = ['⭐ Giornata fortunata!','💰 Occhio ai soldi oggi.','😎 Qualcuno ti sta pensando.','🔥 Energia al massimo!','🍀 Fortuna in arrivo.','⚠️ Calma, non litigare.']
const pesci = [['🐟 Pesce piccolo',10],['🐠 Pesce tropicale',30],['🦈 Squalo',150],['🐙 Polpo',60],['👢 Stivale vecchio',1],['💎 Tesoro sommerso',300]]
const minerali = [['🪨 Pietra',5],['⚙️ Ferro',25],['🥇 Oro',120],['💎 Diamante',300],['🟢 Smeraldo',180]]

// ================= TRIS =================
function disegnaTris(b){ const s=b.map((v,i)=>v||(i+1)); return `${s[0]} | ${s[1]} | ${s[2]}\n--+---+--\n${s[3]} | ${s[4]} | ${s[5]}\n--+---+--\n${s[6]} | ${s[7]} | ${s[8]}` }
function vincitoreTris(b){
  const righe=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]
  for(const [a,c,d] of righe) if(b[a]&&b[a]===b[c]&&b[a]===b[d]) return b[a]
  return b.every(Boolean)?'pareggio':null
}

// ================= AVVIO =================
async function start(){
  const { state, saveCreds } = await useMultiFileAuthState('auth')
  const sock = makeWASocket({ auth:state, logger:pino({level:'silent'}) })

  if(!sock.authState.creds.registered){
    const numero = await ask('Numero del bot con prefisso, es 39333xxxxxxx: ')
await new Promise(r=>setTimeout(r,3000))
console.log('\n🔑 CODICE WHATSAPP:', await sock.requestPairingCode(numero))
                
    console.log('WhatsApp > Dispositivi collegati > Collega con numero di telefono\n')
  }
  sock.ev.on('creds.update', saveCreds)
  sock.ev.on('connection.update', ({connection,lastDisconnect})=>{
    if(connection==='open') console.log('✅ BOT ZWK ONLINE! Scrivi !menu in un gruppo')
    if(connection==='close' && lastDisconnect?.error?.output?.statusCode!==DisconnectReason.loggedOut) start()
  })

  // ================= BENVENUTO =================
  sock.ev.on('group-participants.update', async ({id,participants,action})=>{
    if(!gruppo(id).benvenuto) return
    let meta; try{ meta=await sock.groupMetadata(id) }catch{ return }
    for(const p of participants){
      if(action==='add') await sock.sendMessage(id,{text:`🎉 *BENVENUTO/A* ${tag(p)}!\n\nBenvenuto in *${meta.subject}* 👑\nSiamo in ${meta.participants.length}.\n\n🎮 Scrivi *!menu*\n💰 Hai 100 punti gratis!`,mentions:[p]})
      if(action==='remove') await sock.sendMessage(id,{text:`👋 ${tag(p)} è uscito/a.`,mentions:[p]})
      if(action==='promote') await sock.sendMessage(id,{text:`👑 ${tag(p)} ora è ADMIN!`,mentions:[p]})
      if(action==='demote') await sock.sendMessage(id,{text:`⬇️ ${tag(p)} non è più admin.`,mentions:[p]})
    }
  })

  // ================= MESSAGGI =================
  sock.ev.on('messages.upsert', async ({messages})=>{
    const m=messages[0]
    if(!m.message||m.key.fromMe) return
    const chat=m.key.remoteJid, isGruppo=chat.endsWith('@g.us')
    const sender=m.key.participant||chat
    const testo=(m.message.conversation||m.message.extendedTextMessage?.text||'').trim()
    const cmd=testo.toLowerCase(), args=testo.split(' ').slice(1)
    const menzionati=m.message.extendedTextMessage?.contextInfo?.mentionedJid||[]
    const reply=(t,extra={})=>sock.sendMessage(chat,{text:t,...extra},{quoted:m})
    const me=utente(sender)

    // XP / LEVEL UP
    me.xp+=rand(1,5)
    if(me.xp>=me.livello*100){ me.xp=0; me.livello++; me.punti+=50; await reply(`⭐ *LEVEL UP!* ${tag(sender)}\nLivello *${me.livello}* +50 punti!`,{mentions:[sender]}) }
    salva()

    // ANTI-SPAM
    if(isGruppo&&gruppo(chat).antispam&&!cmd.startsWith('!')){
      const ora=Date.now(), lista=(spam.get(sender)||[]).filter(t=>ora-t<5000)
      lista.push(ora); spam.set(sender,lista)
      if(lista.length===7) return reply(`⚠️ ${tag(sender)} basta spam!`,{mentions:[sender]})
    }
    // ANTI-LINK
    if(isGruppo&&gruppo(chat).antilink&&/(chat\.whatsapp\.com|https?:\/\/)/i.test(testo)){
      try{ await sock.sendMessage(chat,{delete:m.key}) }catch{}
      return reply('🚫 Link non permesso!')
    }

    // ================= MENU =================
    if(cmd==='!menu') return reply(
`🤖 *BOT ZWK - MENU*

🎮 *GIOCHI*
!dado !moneta !slot !roulette
!sasso !carta !forbice
!indovina + !numero 50
!quiz + !risposta ...
!tris + !tris 5
!impiccato + !lettera a
!blackjack + !carta2 / !stai
!matematica !bandiera !duello !ruota

💰 *ECONOMIA*
!profilo !daily !lavoro !pesca !miniera
!banca !deposita 100 !ritira 100
!scommetti 50 !classifica
!negozio !compra corona

🎵 *MUSICA:* !menumusica
🤖 *AI E ALTRO:* !menu2
🚀 *AL MAX:* !menu3
👑 *ADMIN:* !menuadmin`)
    if(cmd==='!menu2') return reply(
`📖 *MENU 2*

🌍 !meteo Roma !wiki cane
!traduci en ciao !crypto bitcoin
!valuta 10 eur usd !notizie
!cane !gatto !foto !voce ciao a tutti
!qr testo !sticker (rispondi a foto)

👤 !fotoprofilo @utente
!profilo2 @utente !regala @utente 50
!toplivelli

🐶 !adotta cane Rex !animale2
!nutri !gioca2

⛏️ !pesca !miniera !caccia !raccogli
😂 !barzelletta !frase !fortuna
!animale !amore !8ball domanda?
🗳️ !sondaggio Pizza o sushi? | Pizza | Sushi
⏰ !promemoria 5 chiama mamma`)
    if(cmd==='!menu3') return reply(
`🚀 *MENU 3 - AL MAX*

🤖 !ai spiegami la fotosintesi
!immagine un drago nello spazio
!storia un robot e un cane !rap

🎉 !verita !sfida2 !preferisci
!scegli pizza | sushi | kebab
!estrai !complimento @utente

🐾 !pokemon pikachu !ricetta pasta
!libro harry potter !consiglio !fatto
🔮 !oroscopo !tarocchi !numerofortuna
🏰 !creaclan Nome !clan !missioni !trofei

🛠️ !password 16 !base64 ciao
!debase64 Y2lhbw== !hash ciao
!bmi 70 175 !eta 2008
!converti 10 km miglia
!maiuscolo ciao !minuscolo CIAO
!contaparole una frase qui !timer 10`)
    if(cmd==='!menumusica') return reply(
`🎵 *MENU MUSICA*

!musica Vasco Rossi Albachiara
!play Sfera Ebbasta
!cerca musica Vasco Rossi
!topmusica !artista Vasco Rossi
!album Vasco Rossi !radio
!testo Vasco Rossi Albachiara
!video Vasco Rossi Albachiara`)
    if(cmd==='!menuadmin') return reply(
`👑 *MENU ADMIN*

!tutti !hidetag messaggio
!apri !chiudi !linkgruppo
!antilink on/off !antispam on/off
!benvenuto on/off
!warn @utente !kick @utente
!promuovi @utente !retrocedi @utente
!nome nuovo nome gruppo
!descrizione nuova descrizione`)

    // ================= BASE / UTILI =================
    if(cmd==='!ping') return reply('pong 🏓 Bot online!')
    if(cmd==='!ora') return reply('🕐 '+new Date().toLocaleString('it-IT',{timeZone:'Europe/Rome'}))
    if(cmd==='!info') return reply('🤖 Bot ZWK in Node.js + Baileys\nComandi: !menu !menu2 !menu3 !menumusica')
    if(cmd==='!barzelletta') return reply(pick(barzellette))
    if(cmd==='!frase') return reply(pick(frasi))
    if(cmd==='!fortuna') return reply(`🍀 Fortuna: *${rand(0,100)}%*`)
    if(cmd==='!animale') return reply('Sei un: '+pick(['🦁 Leone','🐺 Lupo','🦊 Volpe','🐼 Panda','🦅 Aquila','🐯 Tigre','🦈 Squalo','🐉 Drago']))
    if(cmd.startsWith('!amore')) return reply(`❤️ Compatibilità: *${rand(0,100)}%*`)
    if(cmd.startsWith('!8ball')) return reply('🎱 '+pick(['Sì ✅','No ❌','Forse 🤔','Al 100% sì 🔥','Non ci contare 😬','Probabilmente sì 👀']))
    if(cmd.startsWith('!calcola ')){
      const expr=args.join('').replace(/[^0-9+\-*/().]/g,'')
      try{ return reply(`🧮 ${expr} = *${Function('return ('+expr+')')()}*`) }catch{ return reply('❌ Es: !calcola 5*5+2') }
    }
    if(cmd.startsWith('!meteo ')){
      try{ const r=await fetch(`https://wttr.in/${encodeURIComponent(args.join(' '))}?format=%l:+%c+%t+vento+%w&lang=it`); return reply('🌤️ '+await r.text()) }
      catch{ return reply('❌ Meteo non trovato') }
    }
    if(cmd.startsWith('!wiki ')){
      try{ const r=await fetch(`https://it.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(args.join('_'))}`); const j=await r.json()
        return reply(`📚 *${j.title}*\n\n${(j.extract||'Non trovato').slice(0,700)}`) }catch{ return reply('❌ Non trovato') }
    }
    if(cmd.startsWith('!traduci ')){
      const lingua=args[0], frase=args.slice(1).join(' ')
      if(!lingua||!frase) return reply('Es: !traduci en ciao come stai')
      try{ const r=await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(frase)}&langpair=it|${lingua}`); const j=await r.json()
        return reply(`🌍 Traduzione (${lingua}):\n*${j.responseData.translatedText}*`) }catch{ return reply('❌ Traduzione fallita') }
    }
    if(cmd.startsWith('!voce ')){
      const url=`https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(args.join(' ').slice(0,180))}&tl=it&client=tw-ob`
      return sock.sendMessage(chat,{audio:{url},mimetype:'audio/mpeg',ptt:true},{quoted:m})
    }
    if(cmd.startsWith('!crypto')){
      const moneta=(args[0]||'bitcoin').toLowerCase()
      try{ const r=await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${moneta}&vs_currencies=eur,usd`); const j=await r.json()
        if(!j[moneta]) return reply('❌ Es: !crypto bitcoin')
        return reply(`🪙 *${moneta}*\n€ ${j[moneta].eur}\n$ ${j[moneta].usd}`) }catch{ return reply('❌ Errore crypto') }
    }
    if(cmd.startsWith('!valuta ')){
      const [importo,da,a]=args
      try{ const r=await fetch(`https://api.frankfurter.app/latest?amount=${importo}&from=${da.toUpperCase()}&to=${a.toUpperCase()}`); const j=await r.json()
        return reply(`💱 ${importo} ${da.toUpperCase()} = *${j.rates[a.toUpperCase()]} ${a.toUpperCase()}*`) }catch{ return reply('❌ Es: !valuta 10 eur usd') }
    }
    if(cmd==='!notizie'){
      try{ const r=await fetch('https://www.ansa.it/sito/notizie/topnews/topnews_rss.xml'); const xml=await r.text()
        const titoli=[...xml.matchAll(/<title><!\[CDATA\[(.*?)\]\]><\/title>/g)].slice(1,6).map(x=>'• '+x[1])
        return reply('📰 *ULTIME NOTIZIE*\n\n'+(titoli.join('\n')||'Nessuna notizia')) }catch{ return reply('❌ Notizie non disponibili') }
    }
    if(cmd==='!cane'){ const r=await fetch('https://dog.ceo/api/breeds/image/random'); const j=await r.json(); return sock.sendMessage(chat,{image:{url:j.message},caption:'🐶 Cane random!'},{quoted:m}) }
    if(cmd==='!gatto'){ const r=await fetch('https://api.thecatapi.com/v1/images/search'); const j=await r.json(); return sock.sendMessage(chat,{image:{url:j[0].url},caption:'🐱 Gatto random!'},{quoted:m}) }
    if(cmd==='!foto') return sock.sendMessage(chat,{image:{url:'https://picsum.photos/800/600?random='+Date.now()},caption:'📸 Foto random'},{quoted:m})
    if(cmd.startsWith('!qr ')) return sock.sendMessage(chat,{image:{url:`https://api.qrserver.com/v1/create-qr-code/?size=500x500&data=${encodeURIComponent(args.join(' '))}`},caption:'📷 QR code!'},{quoted:m})

    // STICKER
    if(cmd==='!sticker'){
      const quoted=m.message.extendedTextMessage?.contextInfo?.quotedMessage
      const imgMsg=m.message.imageMessage||quoted?.imageMessage
      if(!imgMsg) return reply('🖼️ Rispondi a una foto scrivendo !sticker')
      try{
        const buffer=await downloadMediaMessage({key:m.key,message:{imageMessage:imgMsg}},'buffer',{})
        const sticker=await sharp(buffer).resize(512,512,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).webp().toBuffer()
        return sock.sendMessage(chat,{sticker},{quoted:m})
      }catch{ return reply('❌ Non riesco a fare lo sticker') }
    }

    // ================= MUSICA =================
    if(cmd.startsWith('!musica ')||cmd.startsWith('!play ')){
      const ricerca=args.join(' '); await reply('🎵 Cerco: '+ricerca+'...')
      try{
        const r=await fetch('https://api.deezer.com/search?q='+encodeURIComponent(ricerca)+'&limit=1'); const j=await r.json()
        const c=j.data?.[0]; if(!c) return reply('❌ Canzone non trovata')
        await sock.sendMessage(chat,{image:{url:c.album.cover_big},caption:`🎵 *${c.title}*\n🎤 ${c.artist.name}\n💿 ${c.album.title}\n⏱️ ${Math.floor(c.duration/60)}:${String(c.duration%60).padStart(2,'0')}\n\n🎧 Audio qui sotto 👇`},{quoted:m})
        if(c.preview) await sock.sendMessage(chat,{audio:{url:c.preview},mimetype:'audio/mpeg',ptt:false,fileName:c.title+'.mp3'},{quoted:m})
        return
      }catch{ return reply('❌ Errore musica') }
    }
    if(cmd.startsWith('!cerca musica ')){
      try{ const r=await fetch('https://api.deezer.com/search?q='+encodeURIComponent(args.slice(1).join(' '))+'&limit=5'); const j=await r.json()
        if(!j.data?.length) return reply('❌ Niente trovato')
        return reply('🎵 *RISULTATI*\n\n'+j.data.map((c,i)=>`${i+1}. ${c.title} - ${c.artist.name}`).join('\n')+'\n\n!musica nome per ascoltarla') }catch{ return reply('❌ Errore') }
    }
    if(cmd==='!topmusica'){
      try{ const r=await fetch('https://api.deezer.com/chart/0/tracks?limit=10'); const j=await r.json()
        return reply('🔥 *TOP 10*\n\n'+j.data.map((c,i)=>`${i+1}. ${c.title} - ${c.artist.name}`).join('\n')) }catch{ return reply('❌ Non disponibile') }
    }
    if(cmd.startsWith('!artista ')){
      try{ const r=await fetch('https://api.deezer.com/search/artist?q='+encodeURIComponent(args.join(' '))+'&limit=1'); const j=await r.json(); const a=j.data?.[0]
        if(!a) return reply('❌ Artista non trovato')
        return sock.sendMessage(chat,{image:{url:a.picture_big},caption:`🎤 *${a.name}*\n👥 Fan: ${a.nb_fan.toLocaleString('it-IT')}\n💿 Album: ${a.nb_album}`},{quoted:m}) }catch{ return reply('❌ Errore') }
    }
    if(cmd.startsWith('!album ')){
      try{ const r=await fetch('https://api.deezer.com/search/album?q='+encodeURIComponent(args.join(' '))+'&limit=5'); const j=await r.json()
        if(!j.data?.length) return reply('❌ Album non trovato')
        return reply('💿 *ALBUM*\n\n'+j.data.map((a,i)=>`${i+1}. ${a.title} - ${a.artist.name}`).join('\n')) }catch{ return reply('❌ Errore') }
    }
    if(cmd==='!radio') return reply('📻 *RADIO*\n🎵 RTL 102.5 rtl.it\n🎵 Deejay deejay.it\n🎵 RDS rds.it\n🎵 Radio 105 105.net\n\nOppure: !musica nome canzone')
    if(cmd.startsWith('!testo ')) return reply('📝 Testo:\nhttps://genius.com/search?q='+encodeURIComponent(args.join(' ')))
    if(cmd.startsWith('!video ')) return reply('▶️ Video ufficiale:\nhttps://www.youtube.com/results?search_query='+encodeURIComponent(args.join(' ')))

    // ================= AI =================
    if(cmd.startsWith('!ai ')){
      await reply('🤖 Sto pensando...')
      try{ const r=await fetch('https://text.pollinations.ai/'+encodeURIComponent('Rispondi in italiano, breve e chiaro: '+args.join(' ')))
        return reply('🤖 '+(await r.text()).slice(0,1500)) }catch{ return reply('❌ AI non disponibile') }
    }
    if(cmd.startsWith('!immagine ')){
      await reply('🎨 Creo l immagine...')
      const url='https://image.pollinations.ai/prompt/'+encodeURIComponent(args.join(' '))+'?width=1024&height=1024&nologo=true'
      return sock.sendMessage(chat,{image:{url},caption:'🎨 '+args.join(' ')},{quoted:m})
    }
    if(cmd.startsWith('!storia')){
      try{ const r=await fetch('https://text.pollinations.ai/'+encodeURIComponent('Storia breve e divertente in italiano su: '+(args.join(' ')||'un avventura')))
        return reply('📖 '+(await r.text()).slice(0,1500)) }catch{ return reply('❌ Riprova') }
    }
    if(cmd==='!rap') return reply(pick(['🎤 Io sono il bot, comando il gruppo,\nscrivi !menu e ti faccio il riassunto! 🔥','🎤 Punti in banca, livello che sale,\nchi sfida il bot poi finisce male! 👑','🎤 ZWK nel nome, rispetto nel game,\n!slot, !quiz, sono sempre in fame! 💰']))

    // ================= ECONOMIA / PROFILO =================
    if(cmd==='!profilo'||cmd==='!punti') return reply(`👤 *PROFILO* ${tag(sender)}\n⭐ Livello ${me.livello} (${me.xp}/${me.livello*100} XP)\n💰 Punti ${me.punti} | 🏦 Banca ${me.banca}\n🏆 Vittorie ${me.vittorie}\n🏰 Clan ${me.clan||'nessuno'}\n🎒 ${me.inventario.join(', ')||'vuoto'}`,{mentions:[sender]})
    if(cmd.startsWith('!fotoprofilo')){
      const target=menzionati[0]||sender
      try{ const url=await sock.profilePictureUrl(target,'image'); return sock.sendMessage(chat,{image:{url},caption:`📸 ${tag(target)}`,mentions:[target]},{quoted:m}) }
      catch{ return reply('❌ Foto profilo nascosta') }
    }
    if(cmd.startsWith('!profilo2')){
      const target=menzionati[0]||sender, u=utente(target)
      return reply(`👤 ${tag(target)}\n⭐ Livello ${u.livello}\n💰 ${u.punti} | 🏦 ${u.banca}\n🏆 ${u.vittorie} vittorie`,{mentions:[target]})
    }
    if(cmd.startsWith('!regala')){
      const target=menzionati[0], n=parseInt(args[args.length-1])
      if(!target||!n||n>me.punti) return reply('Es: !regala @utente 50')
      me.punti-=n; utente(target).punti+=n; salva(); return reply(`🎁 Regalati ${n} punti a ${tag(target)}!`,{mentions:[target]})
    }
    if(cmd==='!daily'){
      if(Date.now()-me.ultimoDaily<86400000) return reply('⏳ Daily già preso!')
      me.ultimoDaily=Date.now(); me.punti+=100; salva(); return reply(`🎁 +100 punti! Ora ${me.punti}`)
    }
    if(cmd==='!lavoro'){
      if(Date.now()-me.ultimoLavoro<3600000) return reply('⏳ Puoi lavorare 1 volta all ora!')
      const [nome,min,max]=pick(lavori), g=rand(min,max)
      me.ultimoLavoro=Date.now(); me.punti+=g; salva(); return reply(`${nome}\n💰 +${g} punti! Ora ${me.punti}`)
    }
    if(cmd==='!pesca'||cmd==='!miniera'||cmd==='!caccia'||cmd==='!raccogli'){
      const resta=aspetta(sender,cmd,60); if(resta) return reply(`⏳ Aspetta ${resta} secondi`)
      let nome,valore
      if(cmd==='!pesca') [nome,valore]=pick(pesci)
      if(cmd==='!miniera') [nome,valore]=pick(minerali)
      if(cmd==='!caccia') [nome,valore]=pick([['🐰 Coniglio',20],['🦌 Cervo',70],['🐗 Cinghiale',90],['🍃 Niente',0]])
      if(cmd==='!raccogli') [nome,valore]=pick([['🍎 Mele',15],['🍄 Funghi',35],['🌿 Erbe rare',60],['🍯 Miele',45]])
      me.punti+=valore; salva(); return reply(`${nome}\n💰 +${valore} punti! Ora ${me.punti}`)
    }
    if(cmd==='!banca') return reply(`🏦 Banca: *${me.banca}*\n💰 Tasca: ${me.punti}`)
    if(cmd.startsWith('!deposita ')){ const n=parseInt(args[0]); if(!n||n>me.punti) return reply('❌ Punti insufficienti'); me.punti-=n; me.banca+=n; salva(); return reply(`🏦 Depositati ${n}. Banca ${me.banca}`) }
    if(cmd.startsWith('!ritira ')){ const n=parseInt(args[0]); if(!n||n>me.banca) return reply('❌ Banca insufficiente'); me.banca-=n; me.punti+=n; salva(); return reply(`💰 Ritirati ${n}. Punti ${me.punti}`) }
    if(cmd==='!negozio') return reply('🛒 *NEGOZIO*\n\n'+Object.entries(negozio).map(([k,v])=>`${v.nome} - ${v.prezzo}\n!compra ${k}`).join('\n\n'))
    if(cmd.startsWith('!compra ')){
      const item=negozio[args[0]?.toLowerCase()]; if(!item) return reply('❌ Guarda !negozio')
      if(me.punti<item.prezzo) return reply(`❌ Servono ${item.prezzo}, hai ${me.punti}`)
      me.punti-=item.prezzo; me.inventario.push(item.nome); salva(); return reply(`✅ Comprato ${item.nome}!`)
    }
    if(cmd==='!classifica'){
      const top=Object.entries(db.utenti).sort((a,b)=>(b[1].punti+b[1].banca)-(a[1].punti+a[1].banca)).slice(0,10)
      return reply('🏆 *CLASSIFICA RICCHI*\n\n'+top.map(([id,u],i)=>`${i+1}. ${tag(id)} - ${u.punti+u.banca} ⭐Lv${u.livello}`).join('\n'),{mentions:top.map(([id])=>id)})
    }
    if(cmd==='!toplivelli'){
      const top=Object.entries(db.utenti).sort((a,b)=>b[1].livello-a[1].livello).slice(0,10)
      return reply('⭐ *TOP LIVELLI*\n\n'+top.map(([id,u],i)=>`${i+1}. ${tag(id)} - Livello ${u.livello}`).join('\n'),{mentions:top.map(([id])=>id)})
    }

    // ANIMALE VIRTUALE / CLAN / MISSIONI
    if(cmd.startsWith('!adotta ')){ me.pet={tipo:args[0],nome:args[1]||'Buddy',fame:50,felicita:50}; salva(); return reply(`🐾 Adottato un ${me.pet.tipo} chiamato *${me.pet.nome}*!`) }
    if(cmd==='!animale2'){ if(!me.pet) return reply('Fai !adotta cane Rex'); return reply(`🐾 *${me.pet.nome}* (${me.pet.tipo})\n🍗 Fame ${me.pet.fame}/100\n😊 Felicità ${me.pet.felicita}/100`) }
    if(cmd==='!nutri'){ if(!me.pet) return reply('Prima !adotta cane Rex'); me.pet.fame=Math.min(100,me.pet.fame+30); salva(); return reply(`🍗 ${me.pet.nome} nutrito! Fame ${me.pet.fame}/100`) }
    if(cmd==='!gioca2'){ if(!me.pet) return reply('Prima !adotta cane Rex'); me.pet.felicita=Math.min(100,me.pet.felicita+30); me.pet.fame=Math.max(0,me.pet.fame-10); me.punti+=5; salva(); return reply(`🎾 Giocato con ${me.pet.nome}! +5 punti`) }
    if(cmd.startsWith('!creaclan ')){ me.clan=args.join(' '); salva(); return reply(`🏰 Clan: *${me.clan}*!`) }
    if(cmd==='!clan') return reply(me.clan?`🏰 Il tuo clan: *${me.clan}*`:'Fai !creaclan NomeClan')
    if(cmd==='!missioni') return reply(`🎯 *MISSIONI*\n${me.vittorie>=5?'✅':'⬜'} Vinci 5 giochi (${me.vittorie}/5)\n${me.livello>=5?'✅':'⬜'} Livello 5 (${me.livello}/5)\n${me.punti+me.banca>=1000?'✅':'⬜'} 1000 punti (${me.punti+me.banca}/1000)\n${me.inventario.length?'✅':'⬜'} Compra al !negozio`)
    if(cmd==='!trofei'){
      const t=[]; if(me.vittorie>=1)t.push('🥉 Prima vittoria'); if(me.vittorie>=10)t.push('🥈 10 vittorie'); if(me.vittorie>=50)t.push('🥇 50 vittorie'); if(me.livello>=10)t.push('⭐ Livello 10'); if(me.punti+me.banca>=10000)t.push('💎 10.000 punti')
      return reply('🏆 *TROFEI*\n\n'+(t.join('\n')||'Ancora nessuno, gioca!'))
    }

    // ================= GIOCHI =================
    if(cmd==='!dado') return reply(`🎲 *${rand(1,6)}*`)
    if(cmd==='!moneta') return reply(Math.random()<.5?'🪙 Testa!':'🪙 Croce!')
    if(['!sasso','!carta','!forbice'].includes(cmd)){
      const bot=pick(['sasso','carta','forbice']), tu=cmd.slice(1)
      const vinci=(tu==='sasso'&&bot==='forbice')||(tu==='carta'&&bot==='sasso')||(tu==='forbice'&&bot==='carta')
      if(vinci){me.punti+=10;me.vittorie++;salva()}
      return reply(`Tu: ${tu} | Bot: ${bot}\n${tu===bot?'🤝 Pareggio!':vinci?'🏆 Vinto! +10':'😎 Ho vinto io!'}`)
    }
    if(cmd==='!slot'){
      if(me.punti<10) return reply('❌ Servono 10 punti'); me.punti-=10
      const s=['🍒','🍋','⭐','💎','7️⃣'],a=pick(s),b=pick(s),c=pick(s)
      const vinto=(a===b&&b===c)?(a==='7️⃣'?500:150):(a===b||b===c||a===c)?25:0
      me.punti+=vinto; salva(); return reply(`🎰 | ${a} | ${b} | ${c} |\n${vinto?`🏆 +${vinto} punti!`:'😬 Niente!'}\n💰 ${me.punti}`)
    }
    if(cmd==='!roulette'){ const n=rand(0,36); return reply(`🎡 Roulette: *${n}* ${n===0?'🟢':n%2?'🔴':'⚫'}`) }
    if(cmd==='!ruota'){ const vinto=pick([0,10,20,50,100,200,500]); me.punti+=vinto; salva(); return reply(`🎡 Ruota...\n🏆 Vinti *${vinto} punti*!`) }
    if(cmd.startsWith('!scommetti ')){
      const n=parseInt(args[0]); if(!n||n>me.punti) return reply('❌ Es: !scommetti 50')
      const vinto=Math.random()<.45; me.punti+=vinto?n:-n; salva()
      return reply(vinto?`🏆 Vinti ${n}! Ora ${me.punti}`:`😬 Persi ${n}. Ora ${me.punti}`)
    }
    if(cmd==='!sfida'){
      const vinto=Math.random()<.5; me.punti=Math.max(0,me.punti+(vinto?20:-20)); if(vinto)me.vittorie++; salva()
      return reply(vinto?'⚔️ Sfida vinta! +20 🏆':'⚔️ Sfida persa! -20 😬')
    }
    if(cmd==='!duello'){
      const tu=rand(1,6)+rand(1,6), bot=rand(1,6)+rand(1,6)
      if(tu>bot){me.punti+=30;me.vittorie++;salva()}
      return reply(`🎲🎲 Tu ${tu} | Bot ${bot}\n${tu===bot?'🤝 Pareggio!':tu>bot?'🏆 Vinto! +30':'😎 Ho vinto io!'}`)
    }
    if(cmd==='!indovina'){ numeroSegreto.set(chat,rand(1,100)); return reply('🎯 Numero 1-100. Scrivi *!numero 50*') }
    if(cmd.startsWith('!numero ')){
      if(!numeroSegreto.has(chat)) return reply('Prima !indovina')
      const n=parseInt(args[0]),s=numeroSegreto.get(chat)
      if(n===s){numeroSegreto.delete(chat);me.punti+=50;me.vittorie++;salva();return reply(`🏆 Era ${s}! +50`)}
      return reply(n<s?'⬆️ Più alto!':'⬇️ Più basso!')
    }
    if(cmd==='!quiz'){ const q=pick(quiz); quizAttivi.set(chat,q.r); return reply(`❓ *QUIZ*\n${q.d}\n\n*!risposta ...*`) }
    if(cmd.startsWith('!risposta ')){
      if(!quizAttivi.has(chat)) return reply('Prima !quiz')
      if(args.join(' ').toLowerCase().includes(quizAttivi.get(chat))){quizAttivi.delete(chat);me.punti+=30;me.vittorie++;salva();return reply('🏆 Giusto! +30')}
      return reply('❌ Sbagliato!')
    }
    if(cmd==='!matematica'){
      const a=rand(2,50),b=rand(2,50),op=pick(['+','-','x'])
      matematicaAttiva.set(chat,op==='+'?a+b:op==='-'?a-b:a*b)
      return reply(`🧮 Quanto fa *${a} ${op} ${b}*?\n*!risultato numero*`)
    }
    if(cmd.startsWith('!risultato ')){
      if(!matematicaAttiva.has(chat)) return reply('Prima !matematica')
      if(parseInt(args[0])===matematicaAttiva.get(chat)){matematicaAttiva.delete(chat);me.punti+=25;me.vittorie++;salva();return reply('🏆 Giusto! +25')}
      return reply('❌ Sbagliato!')
    }
    if(cmd==='!bandiera'){ const b=pick(bandiere); bandieraAttiva.set(chat,b.r); return reply(`🏳️ Che paese è?\n\n${b.e}\n\n*!paese nome*`) }
    if(cmd.startsWith('!paese ')){
      if(!bandieraAttiva.has(chat)) return reply('Prima !bandiera')
      if(args.join(' ').toLowerCase().includes(bandieraAttiva.get(chat))){bandieraAttiva.delete(chat);me.punti+=25;me.vittorie++;salva();return reply('🏆 Giusto! +25')}
      return reply('❌ Sbagliato!')
    }
    if(cmd==='!tris'){ trisPartite.set(chat,Array(9).fill(null)); return reply('❌⭕ *TRIS* Tu sei ❌\nScrivi *!tris 5*\n\n'+disegnaTris(trisPartite.get(chat))) }
    if(cmd.startsWith('!tris ')){
      const b=trisPartite.get(chat); if(!b) return reply('Prima !tris')
      const pos=parseInt(args[0])-1; if(pos<0||pos>8||b[pos]) return reply('❌ Casella sbagliata (1-9)')
      b[pos]='❌'; let v=vincitoreTris(b)
      if(!v){ const libere=b.map((x,i)=>x?null:i).filter(x=>x!==null); b[pick(libere)]='⭕'; v=vincitoreTris(b) }
      if(v) trisPartite.delete(chat)
      if(v==='❌'){me.punti+=50;me.vittorie++;salva()}
      return reply(disegnaTris(b)+'\n\n'+(v==='❌'?'🏆 Vinto! +50':v==='⭕'?'😎 Ho vinto io!':v==='pareggio'?'🤝 Pareggio!':'Tocca a te: !tris numero'))
    }
    if(cmd==='!impiccato'){
      const parola=pick(parole); impiccatoPartite.set(chat,{parola,indovinate:[],errori:0})
      return reply(`🪢 *IMPICCATO*\n${'_ '.repeat(parola.length)}\nScrivi *!lettera a*`)
    }
    if(cmd.startsWith('!lettera ')){
      const g=impiccatoPartite.get(chat); if(!g) return reply('Prima !impiccato')
      const lettera=args[0]?.toLowerCase()
      if(g.parola.includes(lettera)) g.indovinate.push(lettera); else g.errori++
      const vista=g.parola.split('').map(l=>g.indovinate.includes(l)?l:'_').join(' ')
      if(!vista.includes('_')){impiccatoPartite.delete(chat);me.punti+=60;me.vittorie++;salva();return reply(`🏆 Era *${g.parola}*! +60`)}
      if(g.errori>=6){impiccatoPartite.delete(chat);return reply(`💀 Perso! Era *${g.parola}*`)}
      return reply(`🪢 ${vista}\n❌ Errori ${g.errori}/6`)
    }
    if(cmd==='!blackjack'){
      const tu=rand(2,11)+rand(2,11), bot=rand(2,11)+rand(2,11)
      blackjackPartite.set(chat,{tu,bot}); return reply(`🃏 *BLACKJACK*\nTu: *${tu}*\n*!carta2* pesca / *!stai* fermati`)
    }
    if(cmd==='!carta2'){
      const g=blackjackPartite.get(chat); if(!g) return reply('Prima !blackjack')
      g.tu+=rand(2,11)
      if(g.tu>21){blackjackPartite.delete(chat);return reply(`💥 Sballato! ${g.tu}. Perso.`)}
      return reply(`🃏 Ora hai *${g.tu}*\n!carta2 o !stai`)
    }
    if(cmd==='!stai'){
      const g=blackjackPartite.get(chat); if(!g) return reply('Prima !blackjack')
      while(g.bot<17) g.bot+=rand(2,11)
      blackjackPartite.delete(chat)
      const vinci=g.bot>21||g.tu>g.bot
      if(vinci&&g.tu!==g.bot){me.punti+=40;me.vittorie++;salva()}
      return reply(`🃏 Tu ${g.tu} | Bot ${g.bot}\n${g.tu===g.bot?'🤝 Pareggio!':vinci?'🏆 Vinto! +40':'😎 Ho vinto io!'}`)
    }

    // ================= PARTY / CERCA / FORTUNA =================
    if(cmd==='!verita') return reply('🤫 *VERITÀ*\n\n'+pick(verita))
    if(cmd==='!sfida2') return reply('🔥 *SFIDA*\n\n'+pick(sfide))
    if(cmd==='!preferisci') return reply('🤔 *PREFERISCI...*\n\n'+pick(['Volare 🦅 o invisibile 👻?','Pizza 🍕 o sushi 🍣 per sempre?','Estate ☀️ o inverno ❄️ eterno?','1 milione ora 💰 o 10 tra 10 anni?']))
    if(cmd.startsWith('!scegli ')){
      const opzioni=testo.slice(8).split('|').map(s=>s.trim()).filter(Boolean)
      if(opzioni.length<2) return reply('Es: !scegli pizza | sushi')
      return reply('🎯 Scelgo: *'+pick(opzioni)+'*')
    }
    if(cmd==='!estrai'&&isGruppo){
      const meta=await sock.groupMetadata(chat), vincitore=pick(meta.participants).id
      utente(vincitore).punti+=50; salva()
      return reply(`🎉 Vincitore: ${tag(vincitore)}! +50 punti`,{mentions:[vincitore]})
    }
    if(cmd.startsWith('!complimento')){
      const target=menzionati[0]||sender
      return reply(`✨ ${tag(target)} `+pick(['hai un energia che spacca 🔥','sei il più forte 👑','stile top 😎','senza di te il gruppo è noioso 💪','sei una leggenda 🚀']),{mentions:[target]})
    }
    if(cmd.startsWith('!pokemon ')){
      try{ const r=await fetch('https://pokeapi.co/api/v2/pokemon/'+args[0].toLowerCase()); const j=await r.json()
        return sock.sendMessage(chat,{image:{url:j.sprites.other['official-artwork'].front_default},caption:`⚡ *${j.name.toUpperCase()}*\nAltezza ${j.height/10}m Peso ${j.weight/10}kg\nTipo: ${j.types.map(t=>t.type.name).join(', ')}`},{quoted:m}) }
      catch{ return reply('❌ Es: !pokemon pikachu') }
    }
    if(cmd.startsWith('!ricetta ')){
      try{ const r=await fetch('https://www.themealdb.com/api/json/v1/1/search.php?s='+encodeURIComponent(args.join(' '))); const j=await r.json(); const meal=j.meals?.[0]
        if(!meal) return reply('❌ Prova in inglese: !ricetta pasta')
        return sock.sendMessage(chat,{image:{url:meal.strMealThumb},caption:`🍽️ *${meal.strMeal}*\n${meal.strInstructions.slice(0,600)}...`},{quoted:m}) }
      catch{ return reply('❌ Errore ricetta') }
    }
    if(cmd.startsWith('!libro ')){
      try{ const r=await fetch('https://www.googleapis.com/books/v1/volumes?q='+encodeURIComponent(args.join(' '))+'&maxResults=1'); const j=await r.json(); const libro=j.items?.[0]?.volumeInfo
        if(!libro) return reply('❌ Libro non trovato')
        return reply(`📚 *${libro.title}*\n✍️ ${libro.authors?.join(', ')||'?'}\n\n${(libro.description||'').slice(0,500)}`) }catch{ return reply('❌ Errore') }
    }
    if(cmd==='!consiglio'){
      try{ const r=await fetch('https://api.adviceslip.com/advice'); const j=await r.json(); return reply('💡 '+j.slip.advice) }
      catch{ return reply('💡 Bevi acqua e non mollare.') }
    }
    if(cmd==='!fatto') return reply('🧠 '+pick(['I polpi hanno 3 cuori 🐙','Il miele non scade mai 🍯','Gli squali esistevano prima degli alberi 🦈','Un giorno su Venere dura più di un anno 🪐']))
    if(cmd==='!oroscopo') return reply('🔮 *OROSCOPO*\n\n'+pick(oroscopo)+`\n🍀 Numero: ${rand(1,99)}`)
    if(cmd==='!tarocchi') return reply('🃏 Hai pescato: *'+pick(['Il Sole ☀️','La Luna 🌙','La Torre ⚡','La Stella ⭐','Il Mago 🎩','La Ruota 🎡'])+'*')
    if(cmd==='!numerofortuna') return reply(`🍀 ${rand(1,90)} - ${rand(1,90)} - ${rand(1,90)} - ${rand(1,90)} - ${rand(1,90)}`)
    if(cmd==='!verofalso') return reply(pick(['🤔 I polpi hanno 3 cuori? VERO 🐙','🤔 La Luna è una stella? FALSO 🌙','🤔 Gli squali sono pesci? VERO 🦈']))

    // ================= STRUMENTI =================
    if(cmd.startsWith('!password')){
      const lung=Math.min(parseInt(args[0])||16,64), caratteri='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%'
      let pass=''; for(let i=0;i<lung;i++) pass+=pick(caratteri.split(''))
      return reply('🔐 Password:\n'+pass)
    }
    if(cmd.startsWith('!base64 ')) return reply('🔤 '+Buffer.from(args.join(' ')).toString('base64'))
    if(cmd.startsWith('!debase64 ')) return reply('🔤 '+Buffer.from(args[0],'base64').toString())
    if(cmd.startsWith('!hash ')) return reply('🔐 SHA256:\n'+crypto.createHash('sha256').update(args.join(' ')).digest('hex'))
    if(cmd.startsWith('!bmi ')){
      const peso=parseFloat(args[0]), altezza=parseFloat(args[1])/100
      if(!peso||!altezza) return reply('Es: !bmi 70 175')
      return reply(`⚖️ BMI: *${(peso/(altezza*altezza)).toFixed(1)}*`)
    }
    if(cmd.startsWith('!eta ')){ const anno=parseInt(args[0]); if(!anno) return reply('Es: !eta 2008'); return reply(`🎂 Circa *${new Date().getFullYear()-anno} anni*`) }
    if(cmd.startsWith('!converti ')){
      const n=parseFloat(args[0]), conversioni={'km-miglia':0.621,'miglia-km':1.609,'kg-libbre':2.205,'libbre-kg':0.454,'m-piedi':3.281,'cm-pollici':0.394}
      const fattore=conversioni[`${args[1]}-${args[2]}`]
      if(!fattore) return reply('Es: !converti 10 km miglia')
      return reply(`📏 ${n} ${args[1]} = *${(n*fattore).toFixed(2)} ${args[2]}*`)
    }
    if(cmd.startsWith('!maiuscolo ')) return reply(args.join(' ').toUpperCase())
    if(cmd.startsWith('!minuscolo ')) return reply(args.join(' ').toLowerCase())
    if(cmd.startsWith('!contaparole ')) return reply(`📝 Parole ${args.length}\nLettere ${args.join('').length}`)
    if(cmd.startsWith('!timer ')){
      const secondi=parseInt(args[0]); if(!secondi||secondi>3600) return reply('Es: !timer 10')
      await reply(`⏱️ Timer ${secondi} secondi!`)
      setTimeout(()=>sock.sendMessage(chat,{text:`⏰ *TEMPO SCADUTO* ${tag(sender)}!`,mentions:[sender]}),secondi*1000); return
    }
    if(cmd.startsWith('!sondaggio ')){
      const parti=testo.slice(11).split('|').map(s=>s.trim()).filter(Boolean)
      if(parti.length<3) return reply('Es: !sondaggio Pizza o sushi? | Pizza | Sushi')
      return sock.sendMessage(chat,{poll:{name:parti[0],values:parti.slice(1),selectableCount:1}})
    }
    if(cmd.startsWith('!promemoria ')){
      const minuti=parseInt(args[0]), cosa=args.slice(1).join(' ')
      if(!minuti||minuti>1440||!cosa) return reply('Es: !promemoria 5 chiama mamma')
      await reply(`⏰ Promemoria tra ${minuti} minuti: ${cosa}`)
      setTimeout(()=>sock.sendMessage(chat,{text:`⏰ *PROMEMORIA* ${tag(sender)}\n${cosa}`,mentions:[sender]}),minuti*60000); return
    }

    // ================= GRUPPO / ADMIN =================
    if(cmd==='!gruppo'&&isGruppo){
      const meta=await sock.groupMetadata(chat)
      return reply(`👥 *${meta.subject}*\nMembri ${meta.participants.length}\nAdmin ${meta.participants.filter(p=>p.admin).length}`)
    }
    const adminCmds=['!tutti','!apri','!chiudi','!linkgruppo']
    const isAdminCmd=adminCmds.includes(cmd)||['!antilink','!antispam','!benvenuto','!warn','!kick','!promuovi','!retrocedi','!hidetag','!nome ','!descrizione '].some(c=>cmd.startsWith(c))
    if(isAdminCmd&&isGruppo){
      const meta=await sock.groupMetadata(chat)
      if(!meta.participants.find(p=>p.id===sender)?.admin) return reply('👑 Solo admin!')
      if(cmd==='!tutti'){ const ids=meta.participants.map(p=>p.id); return sock.sendMessage(chat,{text:'📢 *TUTTI*\n'+ids.map(tag).join(' '),mentions:ids}) }
      if(cmd.startsWith('!hidetag')){ const ids=meta.participants.map(p=>p.id); return sock.sendMessage(chat,{text:args.join(' ')||'📢 Attenzione!',mentions:ids}) }
      if(cmd==='!chiudi'){ await sock.groupSettingUpdate(chat,'announcement'); return reply('🔒 Gruppo chiuso') }
      if(cmd==='!apri'){ await sock.groupSettingUpdate(chat,'not_announcement'); return reply('🔓 Gruppo aperto') }
      if(cmd==='!linkgruppo'){ const codice=await sock.groupInviteCode(chat); return reply('🔗 https://chat.whatsapp.com/'+codice) }
      if(cmd.startsWith('!nome ')){ await sock.groupUpdateSubject(chat,args.join(' ')); return reply('✅ Nome cambiato!') }
      if(cmd.startsWith('!descrizione ')){ await sock.groupUpdateDescription(chat,args.join(' ')); return reply('✅ Descrizione cambiata!') }
      if(cmd.startsWith('!antilink')){ gruppo(chat).antilink=cmd.includes('on'); salva(); return reply('🚫 Anti-link '+(gruppo(chat).antilink?'ON':'OFF')) }
      if(cmd.startsWith('!antispam')){ gruppo(chat).antispam=cmd.includes('on'); salva(); return reply('🛡️ Anti-spam '+(gruppo(chat).antispam?'ON':'OFF')) }
      if(cmd.startsWith('!benvenuto')){ gruppo(chat).benvenuto=cmd.includes('on'); salva(); return reply('👋 Benvenuto '+(gruppo(chat).benvenuto?'ON':'OFF')) }
      if(!menzionati.length) return reply('Tagga una persona. Es: !warn @utente')
      const target=menzionati[0]
      if(cmd.startsWith('!warn')){
        const u=utente(target); u.warn++; salva()
        if(u.warn>=3){ u.warn=0; salva(); await sock.groupParticipantsUpdate(chat,[target],'remove'); return reply(`🚫 ${tag(target)} espulso dopo 3 warn!`,{mentions:[target]}) }
        return reply(`⚠️ ${tag(target)} warn ${u.warn}/3`,{mentions:[target]})
      }
      if(cmd.startsWith('!kick')){ await sock.groupParticipantsUpdate(chat,[target],'remove'); return reply(`🚫 ${tag(target)} espulso.`,{mentions:[target]}) }
      if(cmd.startsWith('!promuovi')){ await sock.groupParticipantsUpdate(chat,[target],'promote'); return reply(`👑 ${tag(target)} ora è admin!`,{mentions:[target]}) }
      if(cmd.startsWith('!retrocedi')){ await sock.groupParticipantsUpdate(chat,[target],'demote'); return reply(`⬇️ ${tag(target)} non è più admin.`,{mentions:[target]}) }
    }
  })
}
start()
