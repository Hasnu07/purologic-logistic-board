// What clients read, one sentence a line: English | Italian | German | Spanish | French.
// {0} stands for anything, {#0} for a number. A star at the start: the scripts on the page need it too. The English must be
// exactly what the page says; after changing a sentence on a client page, change it here as well.
const TEXT = `
{0} – PuroLogic | {0} – PuroLogic | {0} – PuroLogic | {0} – PuroLogic | {0} – PuroLogic
Shipment {#0}, {1} for {2}. | Spedizione {#0}, {1} per {2}. | Sendung {#0}, {1} für {2}. | Envío {#0}, {1} para {2}. | Envoi {#0}, {1} pour {2}.
Shipment {#0}, {1} | Spedizione {#0}, {1} | Sendung {#0}, {1} | Envío {#0}, {1} | Envoi {#0}, {1}
Press a shipment to see your watches and how far they are. | Prema una spedizione per vedere i Suoi orologi e a che punto sono. | Drücken Sie auf eine Sendung, um Ihre Uhren und ihren Stand zu sehen. | Pulse un envío para ver sus relojes y en qué paso están. | Appuyez sur un envoi pour voir vos montres et où elles en sont.
You will see it here as soon as it leaves. | Lo vedrà qui appena parte. | Sie sehen es hier, sobald sie unterwegs ist. | Lo verá aquí en cuanto salga. | Vous le verrez ici dès son départ.
Not final yet | Non ancora definitivo | Noch nicht endgültig | Aún no es definitivo | Pas encore définitif
Final | Definitivo | Endgültig | Definitivo | Définitif
Insurance certificates, delivery receipts and other papers for you, grouped by shipment. | Certificati assicurativi, ricevute di consegna e altri documenti per Lei, per spedizione. | Versicherungsscheine, Empfangsbelege und andere Papiere für Sie, nach Sendung geordnet. | Certificados de seguro, recibos de entrega y otros papeles para usted, por envío. | Certificats d’assurance, reçus de livraison et autres papiers pour vous, par envoi.
Papers for you appear here when we add them. | I documenti per Lei appaiono qui quando li aggiungiamo. | Papiere für Sie erscheinen hier, sobald wir sie hinzufügen. | Los papeles para usted aparecen aquí cuando los añadimos. | Les papiers pour vous apparaissent ici quand nous les ajoutons.
See how far they are | Veda a che punto sono | Sehen, wie weit sie sind | Vea en qué paso están | Voir où elles en sont
Your Home says it in one sentence. | La pagina iniziale lo dice in una frase. | Ihre Startseite sagt es in einem Satz. | Su inicio lo dice en una frase. | Votre accueil le dit en une phrase.
Open the shipment to see each step and when it happened. | Apra la spedizione per vedere ogni passo e quando è avvenuto. | Öffnen Sie die Sendung, um jeden Schritt mit seiner Zeit zu sehen. | Abra el envío para ver cada paso y cuándo ocurrió. | Ouvrez l’envoi pour voir chaque étape et quand elle a eu lieu.
Press Costs. A shipment shows its price once the charges are final. | Prema Costi. Una spedizione mostra il prezzo quando gli importi sono definitivi. | Drücken Sie auf Kosten. Eine Sendung zeigt ihren Preis, sobald die Beträge endgültig sind. | Pulse Costes. Un envío muestra su precio cuando los importes son definitivos. | Appuyez sur Coûts. Un envoi affiche son prix une fois les montants définitifs.
The numbered steps show how far it is. Under Tracking you see when each step happened. | I passaggi numerati mostrano a che punto è. In Tracking vede quando è avvenuto ogni passo. | Die nummerierten Schritte zeigen, wie weit sie ist. Unter Verfolgung steht, wann jeder Schritt war. | Los pasos numerados muestran en qué punto está. En Seguimiento ve cuándo ocurrió cada paso. | Les étapes numérotées montrent où il en est. Sous Suivi, vous voyez quand chaque étape a eu lieu.
A price appears once the charges are final. | Il prezzo appare quando gli importi sono definitivi. | Ein Preis erscheint, sobald die Beträge endgültig sind. | El precio aparece cuando los importes son definitivos. | Un prix apparaît une fois les montants définitifs.
Shipment {#0} | Spedizione {#0} | Sendung {#0} | Envío {#0} | Envoi {#0}
{#0} shipment | {#0} spedizione | {#0} Sendung | {#0} envío | {#0} envoi
{#0} shipments | {#0} spedizioni | {#0} Sendungen | {#0} envíos | {#0} envois
{#0} watch | {#0} orologio | {#0} Uhr | {#0} reloj | {#0} montre
{#0} watches | {#0} orologi | {#0} Uhren | {#0} relojes | {#0} montres
{#0} watch in total | {#0} orologio in totale | {#0} Uhr insgesamt | {#0} reloj en total | {#0} montre au total
{#0} watches in total | {#0} orologi in totale | {#0} Uhren insgesamt | {#0} relojes en total | {#0} montres au total
{#0} payment received | {#0} pagamento ricevuto | {#0} Zahlung erhalten | {#0} pago recibido | {#0} paiement reçu
{#0} payments received | {#0} pagamenti ricevuti | {#0} Zahlungen erhalten | {#0} pagos recibidos | {#0} paiements reçus
{#0} shipments, {#1} watches | {#0} spedizioni, {#1} orologi | {#0} Sendungen, {#1} Uhren | {#0} envíos, {#1} relojes | {#0} envois, {#1} montres
{#0} shipment, {#1} watches | {#0} spedizione, {#1} orologi | {#0} Sendung, {#1} Uhren | {#0} envío, {#1} relojes | {#0} envoi, {#1} montres
{#0} shipments, {#1} watch | {#0} spedizioni, {#1} orologio | {#0} Sendungen, {#1} Uhr | {#0} envíos, {#1} reloj | {#0} envois, {#1} montre
{#0} shipment, {#1} watch | {#0} spedizione, {#1} orologio | {#0} Sendung, {#1} Uhr | {#0} envío, {#1} reloj | {#0} envoi, {#1} montre
{0} in total | {0} in totale | {0} insgesamt | {0} en total | {0} au total
{0} on the move | {0} in movimento | seit {0} unterwegs | {0} en movimiento | {0} en mouvement
{0} waiting for the watches | {0} in attesa degli orologi | seit {0} warten wir auf die Uhren | {0} esperando los relojes | {0} en attente des montres
{0} + {#1} more | {0} + altri {#1} | {0} + {#1} weitere | {0} + {#1} más | {0} + {#1} de plus
Watch {#0} · {1} | Orologio {#0} · {1} | Uhr {#0} · {1} | Reloj {#0} · {1} | Montre {#0} · {1}
See all {#0} | Vedi tutti ({#0}) | Alle {#0} ansehen | Ver los {#0} | Voir les {#0}
for all {#0} watches | per tutti i {#0} orologi | für alle {#0} Uhren | por los {#0} relojes | pour les {#0} montres
for these {#0} watches | per questi {#0} orologi | für diese {#0} Uhren | por estos {#0} relojes | pour ces {#0} montres
You owe us | Ci deve | Sie schulden uns | Nos debe | Vous nous devez
owing on your account | da pagare sul Suo conto | auf Ihrem Konto offen | pendiente en su cuenta | dû sur votre compte
You owe {0} | Deve {0} | Sie schulden {0} | Debe {0} | Vous devez {0}
See what it is for under Costs. | Veda il dettaglio in Costi. | Wofür, steht unter Kosten. | Vea el detalle en Costes. | Voyez le détail sous Coûts.
Your balance is {0} short | Al Suo saldo mancano {0} | Ihrem Guthaben fehlen {0} | A su saldo le faltan {0} | Il manque {0} à votre solde
Catalogue picture, not this exact watch | Foto di catalogo, non questo preciso orologio | Katalogbild, nicht genau diese Uhr | Foto de catálogo, no este reloj exacto | Photo de catalogue, pas cette montre précise
Catalogue pictures | Foto di catalogo | Katalogbilder | Fotos de catálogo | Photos de catalogue
You approved these costs. They are on your account under Costs and payments. | Ha approvato questi costi. Li trova nel Suo account, in Costi e pagamenti. | Sie haben diese Kosten genehmigt. Sie stehen in Ihrem Konto unter Kosten und Zahlungen. | Aprobó estos costes. Están en su cuenta, en Costes y pagos. | Vous avez approuvé ces coûts. Ils figurent dans votre compte, sous Coûts et paiements.
You did not approve these costs. We will be in touch before the shipment moves on. | Non ha approvato questi costi. La contatteremo prima che la spedizione prosegua. | Sie haben diese Kosten nicht genehmigt. Wir melden uns, bevor es weitergeht. | No aprobó estos costes. Le contactaremos antes de continuar con el envío. | Vous n’avez pas approuvé ces coûts. Nous vous contacterons avant de poursuivre l’envoi.
Unknown device | Dispositivo sconosciuto | Unbekanntes Gerät | Dispositivo desconocido | Appareil inconnu
{0} received | {0} ricevuti | {0} erhalten | {0} recibidos | {0} reçus
{0} still to be charged | {0} ancora da addebitare | {0} noch zu belasten | {0} por cobrar | {0} encore à débiter
{0}, signed by {1} | {0}, firmato da {1} | {0}, unterschrieben von {1} | {0}, firmado por {1} | {0}, signé par {1}
, signed by {0} | , firmato da {0} | , unterschrieben von {0} | , firmado por {0} | , signé par {0}
Signed by {0} | Firmato da {0} | Unterschrieben von {0} | Firmado por {0} | Signé par {0}
Signature of {0} | Firma di {0} | Unterschrift von {0} | Firma de {0} | Signature de {0}
Signature | Firma | Unterschrift | Firma | Signature
Picture of the handover | Foto della consegna | Bild der Übergabe | Foto de la entrega | Photo de la remise
Proof of delivery | Prova di consegna | Zustellnachweis | Prueba de entrega | Preuve de livraison
Delivered {0}. | Consegnato {0}. | Zugestellt {0}. | Entregado {0}. | Livré {0}.
Delivered {0}, signed by {1}. | Consegnato {0}, firmato da {1}. | Zugestellt {0}, unterschrieben von {1}. | Entregado {0}, firmado por {1}. | Livré {0}, signé par {1}.
here {0} | qui da {0} | hier seit {0} | aquí desde hace {0} | ici depuis {0}
as of {0} | al {0} | Stand {0} | a {0} | au {0}
since {0}, last active {1} | da {0}, ultima attività {1} | seit {0}, zuletzt aktiv {1} | desde {0}, última actividad {1} | depuis {0}, dernière activité {1}
{0}, this device | {0}, questo dispositivo | {0}, dieses Gerät | {0}, este dispositivo | {0}, cet appareil
{0} on {1}, this device | {0} su {1}, questo dispositivo | {0} auf {1}, dieses Gerät | {0} en {1}, este dispositivo | {0} sur {1}, cet appareil
Hello {0}, | Buongiorno {0}, | Guten Tag {0}, | Hola {0}: | Bonjour {0},
Hello, {0} | Buongiorno, {0} | Guten Tag, {0} | Hola, {0} | Bonjour, {0}
Client {0} | Cliente {0} | Kunde {0} | Cliente {0} | Client {0}
{0}, client {1}, {2} | {0}, cliente {1}, {2} | {0}, Kunde {1}, {2} | {0}, cliente {1}, {2} | {0}, client {1}, {2}
{0}, sent to you {1}. | {0}, inviato il {1}. | {0}, Ihnen gesendet am {1}. | {0}, enviado el {1}. | {0}, envoyé le {1}.
{0} for {1}. {2} to {3} with {4}. | {0} per {1}. Da {2} a {3} con {4}. | {0} für {1}. Von {2} nach {3} mit {4}. | {0} para {1}. De {2} a {3} con {4}. | {0} pour {1}. De {2} à {3} avec {4}.
{0}, charged on delivery | {0}, addebitato alla consegna | {0}, bei Zustellung belastet | {0}, se cobra a la entrega | {0}, débité à la livraison
{0}, tracking number {1} | {0}, numero di tracking {1} | {0}, Sendungsnummer {1} | {0}, número de seguimiento {1} | {0}, numéro de suivi {1}
With {0}. | Con {0}. | Mit {0}. | Con {0}. | Avec {0}.
Sent with {0}. | Spedito con {0}. | Versendet mit {0}. | Enviado con {0}. | Envoyé avec {0}.
Expected {0} | Previsto {0} | Erwartet {0} | Previsto {0} | Prévu {0}
Invoice {0} | Fattura {0} | Rechnung {0} | Factura {0} | Facture {0}
News about {0} | Novità su {0} | Neues zu {0} | Novedades de {0} | Des nouvelles de {0}
History of {0} | Storia di {0} | Verlauf von {0} | Historial de {0} | Historique de {0}
None of your shipments has the number {0}. | Nessuna delle Sue spedizioni ha il numero {0}. | Keine Ihrer Sendungen hat die Nummer {0}. | Ninguno de sus envíos tiene el número {0}. | Aucun de vos envois ne porte le numéro {0}.
Every shipment with the serial {0} is listed here, the newest first. | Qui sono elencate tutte le spedizioni con il numero di serie {0}, dalla più recente. | Hier stehen alle Sendungen mit der Seriennummer {0}, die neueste zuerst. | Aquí aparecen todos los envíos con el número de serie {0}, el más reciente primero. | Tous les envois portant le numéro de série {0} figurent ici, le plus récent en premier.
This watch has no serial number yet. Once it has one, its other shipments show here too. | Questo orologio non ha ancora un numero di serie. Quando lo avrà, qui appariranno anche le altre spedizioni. | Diese Uhr hat noch keine Seriennummer. Sobald sie eine hat, erscheinen hier auch ihre anderen Sendungen. | Este reloj aún no tiene número de serie. Cuando lo tenga, aquí aparecerán también sus otros envíos. | Cette montre n’a pas encore de numéro de série. Dès qu’elle en aura un, ses autres envois apparaîtront ici.
Approve {0} | Approva {0} | {0} genehmigen | Aprobar {0} | Approuver {0}
Total {0} | Totale {0} | Gesamt {0} | Total {0} | Total {0}
Rolex list | Elenco Rolex | Liste Rolex | Lista de Rolex | Liste Rolex
Patek Philippe list | Elenco Patek Philippe | Liste Patek Philippe | Lista de Patek Philippe | Liste Patek Philippe
Audemars Piguet list | Elenco Audemars Piguet | Liste Audemars Piguet | Lista de Audemars Piguet | Liste Audemars Piguet
Richard Mille list | Elenco Richard Mille | Liste Richard Mille | Lista de Richard Mille | Liste Richard Mille
Cartier list | Elenco Cartier | Liste Cartier | Lista de Cartier | Liste Cartier
Top up, {0} | Ricarica, {0} | Aufladung, {0} | Recarga, {0} | Recharge, {0}
Wallet top up, {0} | Ricarica del portafoglio, {0} | Guthaben aufgeladen, {0} | Recarga del monedero, {0} | Recharge du portefeuille, {0}
Payment received, {0} | Pagamento ricevuto, {0} | Zahlung erhalten, {0} | Pago recibido, {0} | Paiement reçu, {0}
Pending: shipping, {0} | In sospeso: spedizione, {0} | Offen: Versand, {0} | Pendiente: envío, {0} | En attente : envoi, {0}
Shipping, {0} | Spedizione, {0} | Versand, {0} | Envío, {0} | Envoi, {0}
Please approve {0}, then we pack it and send it on. | Approvi {0}: poi imballiamo e spediamo. | Bitte genehmigen Sie {0}, dann verpacken und versenden wir. | Apruebe {0} y lo embalamos y enviamos. | Approuvez {0}, puis nous emballons et expédions.
The price for this shipment is {0}. | Il prezzo di questa spedizione è {0}. | Der Preis für diese Sendung beträgt {0}. | El precio de este envío es {0}. | Le prix de cet envoi est de {0}.
Look through the pictures and the list for each watch. If everything is right, approve and we pack it. | Guardi le foto e l’elenco di ogni orologio. Se è tutto a posto, approvi e imballiamo. | Sehen Sie sich die Bilder und die Liste jeder Uhr an. Wenn alles stimmt, genehmigen Sie und wir verpacken. | Revise las fotos y la lista de cada reloj. Si todo está bien, apruebe y lo embalamos. | Regardez les photos et la liste de chaque montre. Si tout est correct, approuvez et nous emballons.
Look through the pictures and the list for each watch. The price for this shipment is {0}. If everything is right, approve and we pack it. | Guardi le foto e l’elenco di ogni orologio. Il prezzo di questa spedizione è {0}. Se è tutto a posto, approvi e imballiamo. | Sehen Sie sich die Bilder und die Liste jeder Uhr an. Der Preis für diese Sendung beträgt {0}. Wenn alles stimmt, genehmigen Sie und wir verpacken. | Revise las fotos y la lista de cada reloj. El precio de este envío es {0}. Si todo está bien, apruebe y lo embalamos. | Regardez les photos et la liste de chaque montre. Le prix de cet envoi est de {0}. Si tout est correct, approuvez et nous emballons.
The price for this shipment is {0}. If everything is right, approve and we pack it. | Il prezzo di questa spedizione è {0}. Se è tutto a posto, approvi e imballiamo. | Der Preis für diese Sendung beträgt {0}. Wenn alles stimmt, genehmigen Sie und wir verpacken. | El precio de este envío es {0}. Si todo está bien, apruebe y lo embalamos. | Le prix de cet envoi est de {0}. Si tout est correct, approuvez et nous emballons.
The price for this shipment is {0}. We pack and send once you approve. | Il prezzo di questa spedizione è {0}. Imballiamo e spediamo appena approva. | Der Preis für diese Sendung beträgt {0}. Wir verpacken und versenden, sobald Sie genehmigen. | El precio de este envío es {0}. Embalamos y enviamos en cuanto apruebe. | Le prix de cet envoi est de {0}. Nous emballons et expédions dès votre accord.
We have checked your watches. Look through the pictures and the list below. The price for this shipment is {0}. We pack and send once you approve. | Abbiamo controllato i Suoi orologi. Guardi le foto e l’elenco qui sotto. Il prezzo di questa spedizione è {0}. Imballiamo e spediamo appena approva. | Wir haben Ihre Uhren geprüft. Sehen Sie sich unten die Bilder und die Liste an. Der Preis für diese Sendung beträgt {0}. Wir verpacken und versenden, sobald Sie genehmigen. | Hemos revisado sus relojes. Vea las fotos y la lista de abajo. El precio de este envío es {0}. Embalamos y enviamos en cuanto apruebe. | Nous avons vérifié vos montres. Regardez les photos et la liste ci-dessous. Le prix de cet envoi est de {0}. Nous emballons et expédions dès votre accord.
We have checked your watches. Look through the pictures and the list below. We pack and send once you approve. | Abbiamo controllato i Suoi orologi. Guardi le foto e l’elenco qui sotto. Imballiamo e spediamo appena approva. | Wir haben Ihre Uhren geprüft. Sehen Sie sich unten die Bilder und die Liste an. Wir verpacken und versenden, sobald Sie genehmigen. | Hemos revisado sus relojes. Vea las fotos y la lista de abajo. Embalamos y enviamos en cuanto apruebe. | Nous avons vérifié vos montres. Regardez les photos et la liste ci-dessous. Nous emballons et expédions dès votre accord.
Thank you. {0} approved for {1}. We will pack it and send it on. | Grazie. {0} approvati per {1}. La imballiamo e la spediamo. | Vielen Dank. {0} für {1} genehmigt. Wir verpacken und versenden. | Gracias. {0} aprobados para {1}. Lo embalamos y lo enviamos. | Merci. {0} approuvés pour {1}. Nous emballons et expédions.
We have been told you do not approve the costs for {0}. We will come back to you. | Abbiamo ricevuto che non approva i costi di {0}. La ricontatteremo. | Sie haben die Kosten für {0} nicht genehmigt. Wir melden uns bei Ihnen. | Hemos recibido que no aprueba los costes de {0}. Le responderemos. | Vous n’approuvez pas les coûts de {0}, c’est noté. Nous reviendrons vers vous.
We will not pack and send the shipment until you have approved the {0} above. | Non imballiamo né spediamo finché non avrà approvato i {0} qui sopra. | Wir verpacken und versenden erst, wenn Sie die {0} oben genehmigt haben. | No embalamos ni enviamos hasta que apruebe los {0} de arriba. | Nous n’emballons et n’expédions qu’après votre accord sur les {0} ci-dessus.
You approved the price: {0}. | Ha approvato il prezzo: {0}. | Sie haben den Preis genehmigt: {0}. | Ha aprobado el precio: {0}. | Vous avez approuvé le prix : {0}.
You approved, with the price of {0}. | Ha approvato, con il prezzo di {0}. | Sie haben genehmigt, zum Preis von {0}. | Ha aprobado, con el precio de {0}. | Vous avez approuvé, au prix de {0}.
You did not approve the price: {0} | Non ha approvato il prezzo: {0} | Sie haben den Preis nicht genehmigt: {0} | No ha aprobado el precio: {0} | Vous n’avez pas approuvé le prix : {0}
You did not approve the price. | Non ha approvato il prezzo. | Sie haben den Preis nicht genehmigt. | No ha aprobado el precio. | Vous n’avez pas approuvé le prix.
You approved these costs on {0}. They are on your account under Costs and payments. | Ha approvato questi costi il {0}. Li trova nel Suo account, in Costi e pagamenti. | Sie haben diese Kosten am {0} genehmigt. Sie stehen in Ihrem Konto unter Kosten und Zahlungen. | Aprobó estos costes el {0}. Están en su cuenta, en Costes y pagos. | Vous avez approuvé ces coûts le {0}. Ils figurent dans votre compte, sous Coûts et paiements.
You did not approve these costs on {0}. We will be in touch before the shipment moves on. | Non ha approvato questi costi il {0}. La contatteremo prima che la spedizione prosegua. | Sie haben diese Kosten am {0} nicht genehmigt. Wir melden uns, bevor es weitergeht. | No aprobó estos costes el {0}. Le contactaremos antes de continuar con el envío. | Vous n’avez pas approuvé ces coûts le {0}. Nous vous contacterons avant de poursuivre l’envoi.
Shipment request sent: {0}, {1} in all. We will confirm it shortly. | Richiesta inviata: {0}, {1} in totale. La confermeremo a breve. | Anfrage gesendet: {0}, {1} insgesamt. Wir bestätigen sie in Kürze. | Solicitud enviada: {0}, {1} en total. La confirmaremos en breve. | Demande envoyée : {0}, {1} au total. Nous la confirmerons rapidement.
No overdue shipping. Next charge {0} on delivery. | Nessun pagamento in ritardo. Prossimo addebito {0} alla consegna. | Keine offenen Versandkosten. Nächste Belastung {0} bei Zustellung. | Sin pagos atrasados. Próximo cargo de {0} a la entrega. | Aucun retard de paiement. Prochain débit de {0} à la livraison.
Your {#0} watches have arrived | I Suoi {#0} orologi sono arrivati | Ihre {#0} Uhren sind angekommen | Sus {#0} relojes han llegado | Vos {#0} montres sont arrivées
Your {#0} watches were sent back | I Suoi {#0} orologi sono stati rispediti | Ihre {#0} Uhren wurden zurückgesendet | Sus {#0} relojes han sido devueltos | Vos {#0} montres ont été renvoyées
Your {#0} watches are held at customs | I Suoi {#0} orologi sono fermi in dogana | Ihre {#0} Uhren liegen beim Zoll | Sus {#0} relojes están retenidos en la aduana | Vos {#0} montres sont retenues à la douane
Your {#0} watches are on the way to {1} | I Suoi {#0} orologi sono in viaggio verso {1} | Ihre {#0} Uhren sind unterwegs nach {1} | Sus {#0} relojes van en camino a {1} | Vos {#0} montres sont en route vers {1}
Your {#0} watches are on the way | I Suoi {#0} orologi sono in viaggio | Ihre {#0} Uhren sind unterwegs | Sus {#0} relojes van en camino | Vos {#0} montres sont en route
We are waiting for your {#0} watches to reach us | Aspettiamo l’arrivo dei Suoi {#0} orologi | Wir warten auf Ihre {#0} Uhren | Esperamos la llegada de sus {#0} relojes | Nous attendons vos {#0} montres
We have checked your {#0} watches | Abbiamo controllato i Suoi {#0} orologi | Wir haben Ihre {#0} Uhren geprüft | Hemos revisado sus {#0} relojes | Nous avons vérifié vos {#0} montres
Your {#0} watches are being confirmed | I Suoi {#0} orologi sono in fase di conferma | Ihre {#0} Uhren werden gerade bestätigt | Sus {#0} relojes se están confirmando | Vos {#0} montres sont en cours de confirmation
We are getting your {#0} watches ready to pack | Prepariamo i Suoi {#0} orologi per l’imballaggio | Wir bereiten Ihre {#0} Uhren zum Verpacken vor | Estamos preparando sus {#0} relojes para embalarlos | Nous préparons vos {#0} montres pour l’emballage
We are packing your {#0} watches | Stiamo imballando i Suoi {#0} orologi | Wir verpacken Ihre {#0} Uhren | Estamos embalando sus {#0} relojes | Nous emballons vos {#0} montres
We are checking your {#0} watches | Stiamo controllando i Suoi {#0} orologi | Wir prüfen Ihre {#0} Uhren | Estamos revisando sus {#0} relojes | Nous vérifions vos {#0} montres
Your watch has arrived | Il Suo orologio è arrivato | Ihre Uhr ist angekommen | Su reloj ha llegado | Votre montre est arrivée
Your watch was sent back | Il Suo orologio è stato rispedito | Ihre Uhr wurde zurückgesendet | Su reloj ha sido devuelto | Votre montre a été renvoyée
Your watch is held at customs | Il Suo orologio è fermo in dogana | Ihre Uhr liegt beim Zoll | Su reloj está retenido en la aduana | Votre montre est retenue à la douane
Your watch is on the way to {0} | Il Suo orologio è in viaggio verso {0} | Ihre Uhr ist unterwegs nach {0} | Su reloj va en camino a {0} | Votre montre est en route vers {0}
Your watch is on the way | Il Suo orologio è in viaggio | Ihre Uhr ist unterwegs | Su reloj va en camino | Votre montre est en route
We are waiting for your watch to reach us | Aspettiamo l’arrivo del Suo orologio | Wir warten auf Ihre Uhr | Esperamos la llegada de su reloj | Nous attendons votre montre
We have checked your watch | Abbiamo controllato il Suo orologio | Wir haben Ihre Uhr geprüft | Hemos revisado su reloj | Nous avons vérifié votre montre
Your watch is being confirmed | Il Suo orologio è in fase di conferma | Ihre Uhr wird gerade bestätigt | Su reloj se está confirmando | Votre montre est en cours de confirmation
We are getting your watch ready to pack | Prepariamo il Suo orologio per l’imballaggio | Wir bereiten Ihre Uhr zum Verpacken vor | Estamos preparando su reloj para embalarlo | Nous préparons votre montre pour l’emballage
We are packing your watch | Stiamo imballando il Suo orologio | Wir verpacken Ihre Uhr | Estamos embalando su reloj | Nous emballons votre montre
We are checking your watch | Stiamo controllando il Suo orologio | Wir prüfen Ihre Uhr | Estamos revisando su reloj | Nous vérifions votre montre
We are looking into what you told us | Stiamo verificando quanto ci ha segnalato | Wir gehen Ihrem Hinweis nach | Estamos revisando lo que nos ha indicado | Nous examinons ce que vous nous avez signalé
Please look at the pictures and tell us if everything is right. | Guardi le foto e ci dica se è tutto a posto. | Bitte sehen Sie sich die Bilder an und sagen Sie uns, ob alles stimmt. | Vea las fotos y díganos si todo está bien. | Regardez les photos et dites-nous si tout est correct.
Is everything right for you? Then we pack it. | È tutto a posto per Lei? Allora lo imballiamo. | Ist alles in Ordnung? Dann verpacken wir. | ¿Está todo bien? Entonces lo embalamos. | Tout est correct ? Alors nous l’emballons.
Is everything right for you? Then we pack them. | È tutto a posto per Lei? Allora li imballiamo. | Ist alles in Ordnung? Dann verpacken wir. | ¿Está todo bien? Entonces los embalamos. | Tout est correct ? Alors nous les emballons.
- and {#0} more | - e altri {#0} | - und {#0} weitere | - y {#0} más | - et {#0} de plus
The price for your shipment is ready. Please look at it and tell us if it is right. | Il prezzo della Sua spedizione è pronto. Lo guardi e ci dica se va bene. | Der Preis für Ihre Sendung steht fest. Bitte sehen Sie ihn an und sagen Sie uns, ob er passt. | El precio de su envío está listo. Véalo y díganos si está bien. | Le prix de votre envoi est prêt. Regardez-le et dites-nous s’il vous convient.
Open the shipment | Apri la spedizione | Sendung öffnen | Abrir el envío | Ouvrir l’envoi
You can switch these emails off on your account page. | Può disattivare queste email nella pagina del Suo account. | Sie können diese E-Mails auf Ihrer Kontoseite abschalten. | Puede desactivar estos correos en la página de su cuenta. | Vous pouvez désactiver ces e-mails sur la page de votre compte.
Choose a new password | Scelga una nuova password | Neues Passwort wählen | Elija una contraseña nueva | Choisissez un nouveau mot de passe
Somebody asked for a new password for your account. If it was you, press the button. It works once, for one hour. | Qualcuno ha chiesto una nuova password per il Suo account. Se è stato Lei, prema il pulsante. Funziona una sola volta, per un’ora. | Jemand hat ein neues Passwort für Ihr Konto angefordert. Wenn Sie das waren, drücken Sie die Taste. Sie funktioniert einmal, eine Stunde lang. | Alguien ha pedido una contraseña nueva para su cuenta. Si ha sido usted, pulse el botón. Funciona una sola vez, durante una hora. | Quelqu’un a demandé un nouveau mot de passe pour votre compte. Si c’est vous, appuyez sur le bouton. Il fonctionne une seule fois, pendant une heure.
If it was not you, do nothing. Your password stays as it is. | Se non è stato Lei, non faccia nulla. La password resta com’è. | Wenn Sie es nicht waren, tun Sie nichts. Ihr Passwort bleibt, wie es ist. | Si no ha sido usted, no haga nada. Su contraseña sigue igual. | Si ce n’est pas vous, ne faites rien. Votre mot de passe reste le même.
Waiting for the watches | In attesa degli orologi | Warten auf die Uhren | Esperando los relojes | En attente des montres
Box General | Scatola generale | Box General | Caja general | Boîte générale
Box Special | Scatola speciale | Box Special | Caja especial | Boîte spéciale
Box Cubitus | Scatola Cubitus | Box Cubitus | Caja Cubitus | Boîte Cubitus
Winder | Rotore | Uhrenbeweger | Rotor de relojes | Remontoir
Accepted | Accettato | Angenommen | Aceptado | Accepté
Received | Ricevuto | Erhalten | Recibido | Reçu
Collected | Ritirato | Abgeholt | Recogido | Collecté
Checking | Controllo | Prüfung | Revisión | Vérification
Checking the watches | Controllo degli orologi | Die Uhren werden geprüft | Revisando los relojes | Vérification des montres
Waiting for you | In attesa di Lei | Wartet auf Sie | Esperando su respuesta | En attente de votre réponse
Waiting for the client | In attesa del cliente | Wartet auf den Kunden | Esperando al cliente | En attente du client
Declined by the client | Rifiutato dal cliente | Vom Kunden abgelehnt | Rechazado por el cliente | Refusé par le client
You said no | Ha detto no | Sie haben abgelehnt | Ha dicho que no | Vous avez refusé
You approved | Ha approvato | Sie haben genehmigt | Ha aprobado | Vous avez approuvé
You approve | Lei approva | Sie genehmigen | Usted aprueba | Vous approuvez
Client approves | Il cliente approva | Kunde genehmigt | El cliente aprueba | Le client approuve
Being confirmed | In fase di conferma | Wird bestätigt | En confirmación | En cours de confirmation
Confirmed | Confermato | Bestätigt | Confirmado | Confirmé
Packing | Imballaggio | Verpackung | Embalaje | Emballage
Packed | Imballato | Verpackt | Embalado | Emballé
On the way | In viaggio | Unterwegs | En camino | En route
Handed to courier | Consegnato al corriere | An den Kurier übergeben | Entregado al mensajero | Remis au transporteur
In transit | In transito | In Zustellung unterwegs | En tránsito | En transit
Out for delivery | In consegna | Wird zugestellt | En reparto | En cours de livraison
Customs hold | Fermo in dogana | Beim Zoll | Retenido en aduana | Retenu en douane
Returned to sender | Restituito al mittente | Zurück an den Absender | Devuelto al remitente | Retourné à l’expéditeur
Delivered | Consegnato | Zugestellt | Entregado | Livré
Delivered to you | Consegnato a Lei | Bei Ihnen angekommen | Entregado a usted | Livré chez vous
Received to delivered | Da ricevuto a consegnato | Von Erhalt bis Zustellung | De recibido a entregado | De la réception à la livraison
Received to returned to sender | Da ricevuto a restituito | Von Erhalt bis Rücksendung | De recibido a devuelto | De la réception au retour
Mon | lun | Mo | lun | lun
Tue | mar | Di | mar | mar
Wed | mer | Mi | mié | mer
Thu | gio | Do | jue | jeu
Fri | ven | Fr | vie | ven
Sat | sab | Sa | sáb | sam
Sun | dom | So | dom | dim
Monday | lunedì | Montag | lunes | lundi
Tuesday | martedì | Dienstag | martes | mardi
Wednesday | mercoledì | Mittwoch | miércoles | mercredi
Thursday | giovedì | Donnerstag | jueves | jeudi
Friday | venerdì | Freitag | viernes | vendredi
Saturday | sabato | Samstag | sábado | samedi
Sunday | domenica | Sonntag | domingo | dimanche
Today | Oggi | Heute | Hoy | Aujourd’hui
today | oggi | heute | hoy | aujourd’hui
yesterday | ieri | gestern | ayer | hier
Previous month | Mese precedente | Voriger Monat | Mes anterior | Mois précédent
Next month | Mese successivo | Nächster Monat | Mes siguiente | Mois suivant
Home | Inizio | Start | Inicio | Accueil
Overview | Panoramica | Übersicht | Resumen | Aperçu
My shipments | Le mie spedizioni | Meine Sendungen | Mis envíos | Mes envois
Shipments | Spedizioni | Sendungen | Envíos | Envois
Shipment | Spedizione | Sendung | Envío | Envoi
Documents | Documenti | Dokumente | Documentos | Documents
Money | Denaro | Geld | Dinero | Argent
Costs | Costi | Kosten | Costes | Coûts
Cost | Costo | Kosten | Coste | Coût
Wallet | Portafoglio | Guthaben | Monedero | Portefeuille
* Get the phone app | L’app per il telefono | App fürs Telefon | La app para el teléfono | L’app pour téléphone
How to use it | Come si usa | So funktioniert es | Cómo se usa | Mode d’emploi
My account | Il mio account | Mein Konto | Mi cuenta | Mon compte
* Sign out | Esci | Abmelden | Cerrar sesión | Se déconnecter
Sign in | Accedi | Anmelden | Iniciar sesión | Se connecter
Menu | Menu | Menü | Menú | Menu
Quick menu | Menu rapido | Schnellmenü | Menú rápido | Menu rapide
Main | Principale | Hauptmenü | Principal | Principal
New | Nuova | Neu | Nuevo | Nouveau
New shipment | Nuova spedizione | Neue Sendung | Nuevo envío | Nouvel envoi
Back | Indietro | Zurück | Atrás | Retour
Hide or show the menu | Nascondi o mostra il menu | Menü aus- oder einblenden | Ocultar o mostrar el menú | Masquer ou afficher le menu
Close the menu | Chiudi il menu | Menü schließen | Cerrar el menú | Fermer le menu
Search my shipments | Cerca nelle mie spedizioni | Meine Sendungen durchsuchen | Buscar en mis envíos | Rechercher dans mes envois
* Switch between light and dark | Passa da chiaro a scuro | Zwischen hell und dunkel wechseln | Cambiar entre claro y oscuro | Passer du clair au sombre
Light or dark | Chiaro o scuro | Hell oder dunkel | Claro u oscuro | Clair ou sombre
PuroLogic home | Pagina iniziale di PuroLogic | PuroLogic Startseite | Inicio de PuroLogic | Accueil PuroLogic
Breadcrumb | Percorso | Pfad | Ruta | Fil d’Ariane
Client | Cliente | Kunde | Cliente | Client
Language | Lingua | Sprache | Idioma | Langue
All shipments | Tutte le spedizioni | Alle Sendungen | Todos los envíos | Tous les envois
See all | Vedi tutto | Alle ansehen | Ver todo | Tout voir
See this shipment | Vedi questa spedizione | Diese Sendung ansehen | Ver este envío | Voir cet envoi
Open | Apri | Öffnen | Abrir | Ouvrir
Download | Scarica | Herunterladen | Descargar | Télécharger
Download {0} | Scarica {0} | {0} herunterladen | Descargar {0} | Télécharger {0}
View | Guarda | Ansehen | Ver | Voir
Image, {0} | Immagine, {0} | Bild, {0} | Imagen, {0} | Image, {0}
Image | Immagine | Bild | Imagen | Image
Picture | Foto | Bild | Foto | Photo
Show me | Mostra | Zeigen | Mostrar | Montrer
Review | Controlla | Ansehen | Revisar | Vérifier
Cancel | Annulla | Abbrechen | Cancelar | Annuler
Remove | Rimuovi | Entfernen | Quitar | Retirer
Status | Stato | Status | Estado | Statut
Active | Attive | Aktiv | Activos | Actifs
Amount | Importo | Betrag | Importe | Montant
Date | Data | Datum | Fecha | Date
Total | Totale | Gesamt | Total | Total
Sent | Inviata | Gesendet | Enviado | Envoyé
What | Cosa | Was | Qué | Quoi
Route | Percorso | Weg | Ruta | Trajet
Courier | Corriere | Kurier | Mensajero | Transporteur
Tracking | Tracking | Verfolgung | Seguimiento | Suivi
Tracking number | Numero di tracking | Sendungsnummer | Número de seguimiento | Numéro de suivi
Progress | Avanzamento | Fortschritt | Progreso | Progression
Pictures | Foto | Bilder | Fotos | Photos
Files | File | Dateien | Archivos | Fichiers
Watches | Orologi | Uhren | Relojes | Montres
Watch | Orologio | Uhr | Reloj | Montre
* watch | orologio | Uhr | reloj | montre
* watches | orologi | Uhren | relojes | montres
Your watches | I Suoi orologi | Ihre Uhren | Sus relojes | Vos montres
Your shipment | La Sua spedizione | Ihre Sendung | Su envío | Votre envoi
More shipments | Altre spedizioni | Weitere Sendungen | Más envíos | Autres envois
Shipment documents | Documenti della spedizione | Dokumente der Sendung | Documentos del envío | Documents de l’envoi
Your newest news | Le Sue ultime novità | Ihre neuesten Nachrichten | Sus últimas novedades | Vos dernières nouvelles
Your requests | Le Sue richieste | Ihre Anfragen | Sus solicitudes | Vos demandes
Your wallet | Il Suo portafoglio | Ihr Guthaben | Su monedero | Votre portefeuille
Your turn | Tocca a Lei | Sie sind dran | Su turno | À vous
Needs your approval | Serve la Sua approvazione | Ihre Genehmigung fehlt | Necesita su aprobación | Votre accord est nécessaire
Waiting for your approval | In attesa della Sua approvazione | Wartet auf Ihre Genehmigung | Esperando su aprobación | En attente de votre accord
Check and approve | Controlla e approva | Prüfen und genehmigen | Revisar y aprobar | Vérifier et approuver
All costs | Tutti i costi | Alle Kosten | Todos los costes | Tous les coûts
See the costs | Vedi i costi | Kosten ansehen | Ver los costes | Voir les coûts
See the price | Vedi il prezzo | Preis ansehen | Ver el precio | Voir le prix
see your costs | veda i Suoi costi | Ihre Kosten ansehen | ver sus costes | voir vos coûts
Look at the pictures and the price. | Guardi le foto e il prezzo. | Sehen Sie sich die Bilder und den Preis an. | Vea las fotos y el precio. | Regardez les photos et le prix.
Look at the pictures, then accept or tell us what is wrong. | Guardi le foto, poi accetti o ci dica cosa non va. | Sehen Sie sich die Bilder an und genehmigen Sie, oder sagen Sie uns, was nicht stimmt. | Vea las fotos y acepte, o díganos qué está mal. | Regardez les photos, puis acceptez ou dites-nous ce qui ne va pas.
With us or on the way | Da noi o in viaggio | Bei uns oder unterwegs | Con nosotros o en camino | Chez nous ou en route
in your credit | a Suo credito | zu Ihren Gunsten | a su favor | en votre faveur
nothing pending | niente in sospeso | nichts offen | nada pendiente | rien en attente
nothing received yet | ancora niente ricevuto | noch nichts erhalten | nada recibido aún | rien reçu pour l’instant
nothing to pay | niente da pagare | nichts zu zahlen | nada que pagar | rien à payer
your account is settled | il Suo conto è in pari | Ihr Konto ist ausgeglichen | su cuenta está al día | votre compte est à jour
Send us your first watches | Ci invii i Suoi primi orologi | Senden Sie uns Ihre ersten Uhren | Envíenos sus primeros relojes | Envoyez-nous vos premières montres
Tell us where to collect them, or send them in. You will see every step here, with pictures. | Ci dica dove ritirarli, oppure ce li spedisca. Vedrà qui ogni passaggio, con le foto. | Sagen Sie uns, wo wir sie abholen, oder schicken Sie sie uns. Hier sehen Sie jeden Schritt mit Bildern. | Díganos dónde recogerlos o envíenoslos. Verá aquí cada paso, con fotos. | Dites-nous où les collecter, ou envoyez-les. Vous verrez ici chaque étape, avec des photos.
No shipments are moving right now. | Nessuna spedizione in movimento al momento. | Zurzeit ist keine Sendung unterwegs. | Ahora mismo no hay envíos en movimiento. | Aucun envoi en mouvement pour l’instant.
No updates yet today. Tracking updates and collections show up here as they happen. | Oggi ancora nessuna novità. Gli aggiornamenti appaiono qui man mano. | Heute gibt es noch nichts Neues. Neuigkeiten erscheinen hier, sobald es sie gibt. | Hoy aún no hay novedades. Las actualizaciones aparecen aquí según ocurren. | Pas encore de nouvelles aujourd’hui. Les mises à jour apparaissent ici au fur et à mesure.
You have not sent a shipment with us yet. | Non ha ancora spedito nulla con noi. | Sie haben noch nichts mit uns versendet. | Aún no ha enviado nada con nosotros. | Vous n’avez encore rien expédié avec nous.
You have not sent a request yet. Press | Non ha ancora inviato una richiesta. Prema | Sie haben noch keine Anfrage gesendet. Drücken Sie | Aún no ha enviado ninguna solicitud. Pulse | Vous n’avez pas encore envoyé de demande. Appuyez sur
to send one. | per inviarne una. | , um eine zu senden. | para enviar una. | pour en envoyer une.
Nothing matches that search. | Nessun risultato per questa ricerca. | Zu dieser Suche gibt es nichts. | No hay resultados para esa búsqueda. | Aucun résultat pour cette recherche.
Nothing here yet. | Ancora niente qui. | Hier ist noch nichts. | Aún no hay nada aquí. | Rien ici pour l’instant.
A request is what you send us. Once we have the watches it becomes a shipment with its own numbers. | La richiesta è ciò che ci invia Lei. Quando abbiamo gli orologi diventa una spedizione con i suoi numeri. | Eine Anfrage senden Sie an uns. Sobald die Uhren bei uns sind, wird daraus eine Sendung mit eigenen Nummern. | Una solicitud es lo que usted nos envía. Cuando tenemos los relojes, se convierte en un envío con sus propios números. | Une demande est ce que vous nous envoyez. Dès que nous avons les montres, elle devient un envoi avec ses propres numéros.
You send them to us | Ce li spedisce Lei | Sie senden sie uns | Usted nos los envía | Vous nous les envoyez
Waiting for us | In attesa di noi | Wartet auf uns | Esperándonos | En attente de notre part
Now a shipment | Ora è una spedizione | Jetzt eine Sendung | Ya es un envío | Devenue un envoi
Cancelled | Annullata | Storniert | Cancelado | Annulé
Cancel this request | Annulla questa richiesta | Diese Anfrage stornieren | Cancelar esta solicitud | Annuler cette demande
Cancel this request? | Annullare questa richiesta? | Diese Anfrage stornieren? | ¿Cancelar esta solicitud? | Annuler cette demande ?
Yes, cancel it | Sì, annulla | Ja, stornieren | Sí, cancelar | Oui, annuler
Request cancelled. | Richiesta annullata. | Anfrage storniert. | Solicitud cancelada. | Demande annulée.
Request a new shipment | Richiedi una nuova spedizione | Neue Sendung anfragen | Solicitar un nuevo envío | Demander un nouvel envoi
Tell us where to collect the watches, or send them in. | Ci dica dove ritirare gli orologi, oppure ce li spedisca. | Sagen Sie uns, wo wir die Uhren abholen, oder schicken Sie sie uns. | Díganos dónde recoger los relojes o envíenoslos. | Dites-nous où collecter les montres, ou envoyez-les.
Tell us how the watches reach us, where they are going, and what is in the shipment. We confirm it, collect the watches and give every one its own number. | Ci dica come ci arrivano gli orologi, dove vanno e cosa contiene la spedizione. Confermiamo, ritiriamo gli orologi e diamo a ciascuno il suo numero. | Sagen Sie uns, wie die Uhren zu uns kommen, wohin sie gehen und was in der Sendung ist. Wir bestätigen, holen die Uhren ab und geben jeder eine eigene Nummer. | Díganos cómo nos llegan los relojes, adónde van y qué contiene el envío. Lo confirmamos, recogemos los relojes y damos a cada uno su número. | Dites-nous comment les montres nous parviennent, où elles vont et ce que contient l’envoi. Nous confirmons, collectons les montres et donnons un numéro à chacune.
How the watches reach us | Come ci arrivano gli orologi | Wie die Uhren zu uns kommen | Cómo nos llegan los relojes | Comment les montres nous parviennent
Collection or delivery | Ritiro o consegna | Abholung oder Anlieferung | Recogida o entrega | Collecte ou livraison
Do you want us to collect the watches from you, or will you send them to us? | Vuole che ritiriamo gli orologi da Lei, o ce li spedisce Lei? | Sollen wir die Uhren bei Ihnen abholen, oder senden Sie sie uns? | ¿Quiere que recojamos los relojes o nos los envía usted? | Voulez-vous que nous collections les montres chez vous, ou nous les envoyez-vous ?
Collection · you collect from me | Ritiro · li ritirate da me | Abholung · Sie holen bei mir ab | Recogida · los recogen ustedes | Collecte · vous venez les chercher
Delivery · I will send them to you | Consegna · ve li spedisco io | Anlieferung · ich sende sie Ihnen | Entrega · los envío yo | Livraison · je vous les envoie
Collection address | Indirizzo di ritiro | Abholadresse | Dirección de recogida | Adresse de collecte
Collect from | Ritirare da | Abholen bei | Recoger en | Collecter chez
Collection date and time | Data e ora del ritiro | Datum und Uhrzeit der Abholung | Fecha y hora de recogida | Date et heure de collecte
Name to contact at collection | Persona da contattare al ritiro | Ansprechperson bei der Abholung | Persona de contacto en la recogida | Personne à contacter pour la collecte
Who we ask for | Di chi dobbiamo chiedere | Nach wem wir fragen | Por quién preguntamos | Qui demander
Tell us the address we should collect from. | Ci dica l’indirizzo da cui ritirare. | Sagen Sie uns, wo wir abholen sollen. | Díganos la dirección donde recoger. | Indiquez-nous l’adresse de collecte.
Send the watches to this address | Spedisca gli orologi a questo indirizzo | Senden Sie die Uhren an diese Adresse | Envíe los relojes a esta dirección | Envoyez les montres à cette adresse
Tell us the tracking number once it is on its way, in the note at the bottom. | Ci comunichi il numero di tracking quando è partito, nella nota in fondo. | Teilen Sie uns die Sendungsnummer mit, sobald sie unterwegs ist, unten in der Notiz. | Indíquenos el número de seguimiento cuando esté en camino, en la nota de abajo. | Indiquez-nous le numéro de suivi une fois l’envoi parti, dans la note en bas.
Delivery address | Indirizzo di consegna | Lieferadresse | Dirección de entrega | Adresse de livraison
Where the shipment is going. This is what gets printed on the label. | Dove va la spedizione. È ciò che viene stampato sull’etichetta. | Wohin die Sendung geht. Das wird auf das Etikett gedruckt. | Adónde va el envío. Es lo que se imprime en la etiqueta. | Où va l’envoi. C’est ce qui est imprimé sur l’étiquette.
Your address | Il Suo indirizzo | Ihre Adresse | Su dirección | Votre adresse
Name or company | Nome o azienda | Name oder Firma | Nombre o empresa | Nom ou société
Address line 1 | Indirizzo, riga 1 | Adresszeile 1 | Dirección, línea 1 | Adresse, ligne 1
Address line 2 | Indirizzo, riga 2 | Adresszeile 2 | Dirección, línea 2 | Adresse, ligne 2
City | Città | Stadt | Ciudad | Ville
Post code | CAP | Postleitzahl | Código postal | Code postal
Country | Paese | Land | País | Pays
Phone number | Numero di telefono | Telefonnummer | Número de teléfono | Numéro de téléphone
Street Postcode City COUNTRY | Via CAP Città PAESE | Straße PLZ Stadt LAND | Calle Código postal Ciudad PAÍS | Rue Code postal Ville PAYS
Optional | Facoltativo | Optional | Opcional | Facultatif
What is in the shipment | Cosa contiene la spedizione | Was in der Sendung ist | Qué contiene el envío | Contenu de l’envoi
What you are asking us to move. | Cosa ci chiede di trasportare. | Was wir transportieren sollen. | Lo que nos pide transportar. | Ce que vous nous demandez de transporter.
What are you sending with it | Cosa spedisce insieme | Was senden Sie mit | Qué envía con él | Qu’envoyez-vous avec
One watch or several. Model, reference and value are needed for every watch; the rest helps us check it in. | Un orologio o più. Modello, referenza e valore dichiarato servono per ogni orologio; il resto ci aiuta al controllo. | Eine Uhr oder mehrere. Modell, Referenz und angegebener Wert sind für jede Uhr nötig; der Rest hilft uns bei der Prüfung. | Uno o varios relojes. Para cada uno necesitamos modelo, referencia y valor declarado; lo demás nos ayuda a revisarlo. | Une ou plusieurs montres. Modèle, référence et valeur déclarée sont nécessaires pour chacune ; le reste nous aide à la vérifier.
Add another watch | Aggiungi un altro orologio | Weitere Uhr hinzufügen | Añadir otro reloj | Ajouter une montre
Brand | Marca | Marke | Marca | Marque
Choose a brand | Scelga una marca | Marke wählen | Elija una marca | Choisissez une marque
Other | Altro | Andere | Otro | Autre
Model | Modello | Modell | Modelo | Modèle
Reference | Referenza | Referenz | Referencia | Référence
Serial | Numero di serie | Seriennummer | Número de serie | Numéro de série
Serial, optional | Numero di serie, facoltativo | Seriennummer, optional | Número de serie, opcional | Numéro de série, facultatif
Watch date | Data dell’orologio | Datum der Uhr | Fecha del reloj | Date de la montre
Watch date, optional | Data dell’orologio, facoltativa | Datum der Uhr, optional | Fecha del reloj, opcional | Date de la montre, facultative
Year or card date | Anno o data sulla garanzia | Jahr oder Datum der Karte | Año o fecha de la tarjeta | Année ou date de la carte
Watch no. | N. orologio | Uhr-Nr. | N.º de reloj | N° de montre
Watch details | Dettagli dell’orologio | Angaben zur Uhr | Datos del reloj | Détails de la montre
Value, {0} | Valore, {0} | Wert, {0} | Valor, {0} | Valeur, {0}
Work finalized | Lavoro concluso | Arbeit abgeschlossen | Trabajo finalizado | Travail finalisé
You pay | Paga | Sie zahlen | Paga | Vous payez
Value | Valore | Wert | Valor | Valeur
Total value | Valore totale | Gesamtwert | Valor total | Valeur totale
The value is what the insurance is based on. Add up every watch honestly — it is what we insure the box for. | L’assicurazione si basa sul valore dichiarato. Sommi ogni orologio con precisione: è la cifra per cui assicuriamo il pacco. | Die Versicherung richtet sich nach dem angegebenen Wert. Geben Sie jede Uhr ehrlich an: Auf diese Summe versichern wir das Paket. | El seguro se basa en el valor declarado. Sume cada reloj con exactitud: es la cantidad por la que aseguramos el paquete. | L’assurance se base sur la valeur déclarée. Additionnez chaque montre avec exactitude : c’est le montant assuré pour le colis.
Picture of the watch, optional | Foto dell’orologio, facoltativa | Bild der Uhr, optional | Foto del reloj, opcional | Photo de la montre, facultative
Note, optional | Nota, facoltativa | Notiz, optional | Nota, opcional | Note, facultative
A tracking number, a time that suits you better, anything we should know. | Un numero di tracking, un orario migliore, qualsiasi cosa dobbiamo sapere. | Eine Sendungsnummer, eine bessere Uhrzeit, alles, was wir wissen sollten. | Un número de seguimiento, una hora mejor, lo que debamos saber. | Un numéro de suivi, une heure qui vous convient mieux, tout ce que nous devons savoir.
Anything else | Altro | Sonst noch etwas | Algo más | Autre chose
· tick everything in the box; the list follows the brand | · spunti tutto ciò che è nella scatola; l’elenco segue la marca | · haken Sie alles an, was in der Box ist; die Liste richtet sich nach der Marke | · marque todo lo que va en la caja; la lista depende de la marca | · cochez tout ce qui est dans la boîte ; la liste suit la marque
Send the request | Invia la richiesta | Anfrage senden | Enviar la solicitud | Envoyer la demande
What happens next | Cosa succede dopo | Wie es weitergeht | Qué pasa después | Et ensuite
We confirm the request and collect the watches, or wait for them to arrive. | Confermiamo la richiesta e ritiriamo gli orologi, o aspettiamo che arrivino. | Wir bestätigen die Anfrage und holen die Uhren ab oder warten auf ihre Ankunft. | Confirmamos la solicitud y recogemos los relojes, o esperamos a que lleguen. | Nous confirmons la demande et collectons les montres, ou attendons leur arrivée.
We check every watch in, photograph it and give it its own number. | Controlliamo ogni orologio, lo fotografiamo e gli diamo un numero. | Wir prüfen jede Uhr, fotografieren sie und geben ihr eine eigene Nummer. | Revisamos cada reloj, lo fotografiamos y le damos su número. | Nous vérifions chaque montre, la photographions et lui donnons un numéro.
You see what we received, with pictures, and accept it or tell us what is wrong. | Vede cosa abbiamo ricevuto, con le foto, e accetta o ci dice cosa non va. | Sie sehen mit Bildern, was wir erhalten haben, und genehmigen es oder sagen uns, was nicht stimmt. | Ve lo que hemos recibido, con fotos, y lo acepta o nos dice qué está mal. | Vous voyez ce que nous avons reçu, avec photos, et vous l’acceptez ou nous dites ce qui ne va pas.
You follow the shipment here at every step, with the papers attached. | Segue qui la spedizione passo per passo, con i documenti allegati. | Sie verfolgen die Sendung hier Schritt für Schritt, mit allen Papieren. | Sigue aquí el envío paso a paso, con los papeles adjuntos. | Vous suivez l’envoi ici à chaque étape, avec les papiers joints.
What happens now | Cosa succede ora | Was jetzt passiert | Qué pasa ahora | Où en est-on
Please check and approve | Controlli e approvi | Bitte prüfen und genehmigen | Revise y apruebe | Vérifiez et approuvez
Please check what we received | Controlli cosa abbiamo ricevuto | Bitte prüfen Sie, was wir erhalten haben | Revise lo que hemos recibido | Vérifiez ce que nous avons reçu
Please approve the price | Approvi il prezzo | Bitte genehmigen Sie den Preis | Apruebe el precio | Approuvez le prix
Please approve these costs | Approvi questi costi | Bitte genehmigen Sie diese Kosten | Apruebe estos costes | Approuvez ces coûts
Approve | Approva | Genehmigen | Aprobar | Approuver
Something is wrong | Qualcosa non va | Etwas stimmt nicht | Algo está mal | Quelque chose ne va pas
These costs are not right | Questi costi non sono corretti | Diese Kosten stimmen nicht | Estos costes no son correctos | Ces coûts ne sont pas corrects
Do not approve these costs | Non approvo questi costi | Diese Kosten nicht genehmigen | No aprobar estos costes | Ne pas approuver ces coûts
Tell us what is missing or wrong | Ci dica cosa manca o non va | Sagen Sie uns, was fehlt oder nicht stimmt | Díganos qué falta o está mal | Dites-nous ce qui manque ou ne va pas
Tell us what is missing or wrong, so we can put it right. | Ci dica cosa manca o non va, così possiamo rimediare. | Sagen Sie uns, was fehlt oder nicht stimmt, damit wir es in Ordnung bringen. | Díganos qué falta o está mal para que lo arreglemos. | Dites-nous ce qui manque ou ne va pas, pour que nous puissions y remédier.
Tell us what is wrong with the price | Ci dica cosa non va nel prezzo | Sagen Sie uns, was am Preis nicht stimmt | Díganos qué está mal en el precio | Dites-nous ce qui ne va pas dans le prix
Tell us what is wrong, optional | Ci dica cosa non va, facoltativo | Sagen Sie uns, was nicht stimmt, optional | Díganos qué está mal, opcional | Dites-nous ce qui ne va pas, facultatif
Missing clasp link, wrong warranty card | Manca una maglia, garanzia sbagliata | Glied der Schließe fehlt, falsche Garantiekarte | Falta un eslabón, tarjeta de garantía equivocada | Maillon manquant, mauvaise carte de garantie
The insurance was supposed to be included | L’assicurazione doveva essere inclusa | Die Versicherung sollte enthalten sein | El seguro debía estar incluido | L’assurance devait être comprise
Send, do not approve | Invia, non approvo | Senden, nicht genehmigen | Enviar, no aprobar | Envoyer, ne pas approuver
We are waiting for your watches | Aspettiamo i Suoi orologi | Wir warten auf Ihre Uhren | Esperamos sus relojes | Nous attendons vos montres
As soon as they reach us we check them in, and you will see it here. | Appena arrivano li controlliamo e lo vedrà qui. | Sobald sie da sind, prüfen wir sie, und Sie sehen es hier. | En cuanto lleguen los revisamos y lo verá aquí. | Dès leur arrivée nous les vérifions, et vous le verrez ici.
We are checking your watches | Stiamo controllando i Suoi orologi | Wir prüfen Ihre Uhren | Estamos revisando sus relojes | Nous vérifions vos montres
We tick off everything that came, note the condition and take pictures. You will be asked to approve what we found. | Verifichiamo tutto ciò che è arrivato, annotiamo le condizioni e scattiamo foto. Le chiederemo di approvare quanto trovato. | Wir haken alles ab, was angekommen ist, notieren den Zustand und machen Bilder. Danach bitten wir Sie um Ihre Genehmigung. | Comprobamos todo lo que ha llegado, anotamos el estado y hacemos fotos. Le pediremos que apruebe lo que encontremos. | Nous vérifions tout ce qui est arrivé, notons l’état et prenons des photos. Vous serez invité à approuver nos constats.
We tick off everything that came, note the condition and take pictures. We will go through what we found with you. | Verifichiamo tutto ciò che è arrivato, annotiamo le condizioni e scattiamo foto. Ne parleremo con Lei. | Wir haken alles ab, was angekommen ist, notieren den Zustand und machen Bilder. Das Ergebnis besprechen wir mit Ihnen. | Comprobamos todo lo que ha llegado, anotamos el estado y hacemos fotos. Lo repasaremos con usted. | Nous vérifions tout ce qui est arrivé, notons l’état et prenons des photos. Nous ferons le point avec vous.
This shipment also carries watches of other clients, so it is not approved here. We will confirm your watches and your price with you directly. | Questa spedizione contiene anche orologi di altri clienti, quindi non si approva qui. Confermeremo direttamente con Lei i Suoi orologi e il Suo prezzo. | Diese Sendung enthält auch Uhren anderer Kunden und wird deshalb nicht hier genehmigt. Wir klären Ihre Uhren und Ihren Preis direkt mit Ihnen. | Este envío lleva también relojes de otros clientes, por eso no se aprueba aquí. Confirmaremos con usted sus relojes y su precio. | Cet envoi contient aussi des montres d’autres clients, il ne s’approuve donc pas ici. Nous confirmerons vos montres et votre prix directement avec vous.
This shipment also carries watches of other clients. You see your own watches and your own part of the cost here. | Questa spedizione contiene anche orologi di altri clienti. Qui vede i Suoi orologi e la Sua parte del costo. | Diese Sendung enthält auch Uhren anderer Kunden. Hier sehen Sie Ihre eigenen Uhren und Ihren Teil der Kosten. | Este envío lleva también relojes de otros clientes. Aquí ve sus relojes y su parte del coste. | Cet envoi contient aussi des montres d’autres clients. Vous voyez ici vos montres et votre part du coût.
This shipment is shared with other clients, so its papers are not shown here. Ask us if you need a copy. | Questa spedizione è condivisa con altri clienti, quindi i documenti non sono mostrati qui. Ce li chieda se Le servono. | Diese Sendung wird mit anderen Kunden geteilt, deshalb zeigen wir ihre Papiere hier nicht. Fragen Sie uns, wenn Sie eine Kopie brauchen. | Este envío se comparte con otros clientes, por eso sus papeles no se muestran aquí. Pídanos una copia si la necesita. | Cet envoi est partagé avec d’autres clients, ses papiers ne sont donc pas affichés ici. Demandez-nous une copie si besoin.
We will put it right and ask you to approve again. | Sistemeremo e Le chiederemo di approvare di nuovo. | Wir bringen es in Ordnung und bitten Sie erneut um Ihre Genehmigung. | Lo arreglaremos y le pediremos que apruebe de nuevo. | Nous allons y remédier et vous demander à nouveau votre accord.
Thank you, approved | Grazie, approvato | Danke, genehmigt | Gracias, aprobado | Merci, c’est approuvé
We are getting your shipment ready to pack. | Prepariamo la Sua spedizione per l’imballaggio. | Wir bereiten Ihre Sendung zum Verpacken vor. | Estamos preparando su envío para embalarlo. | Nous préparons votre envoi pour l’emballage.
We are getting the shipment ready to pack. | Prepariamo la spedizione per l’imballaggio. | Wir bereiten die Sendung zum Verpacken vor. | Estamos preparando el envío para embalarlo. | Nous préparons l’envoi pour l’emballage.
We are packing your shipment | Stiamo imballando la Sua spedizione | Wir verpacken Ihre Sendung | Estamos embalando su envío | Nous emballons votre envoi
Your shipment is on the way | La Sua spedizione è in viaggio | Ihre Sendung ist unterwegs | Su envío está en camino | Votre envoi est en route
We will post each update here. | Pubblicheremo qui ogni aggiornamento. | Wir zeigen hier jede Neuigkeit. | Publicaremos aquí cada novedad. | Nous publierons ici chaque nouvelle.
On the way to the next place | In viaggio verso la prossima tappa | Unterwegs zur nächsten Station | En camino al siguiente lugar | En route vers la prochaine étape
Parts of this shipment | Parti di questa spedizione | Teile dieser Sendung | Partes de este envío | Parties de cet envoi
Situation | Situazione | Stand | Situación | Situation
Good standing | In regola | Alles in Ordnung | Al corriente | En règle
Time since received | Tempo dal ricevimento | Zeit seit Erhalt | Tiempo desde la recepción | Temps depuis la réception
Pictures appear here once the watches are with us and checked. | Le foto appaiono qui quando gli orologi sono arrivati e controllati. | Bilder erscheinen hier, sobald die Uhren bei uns und geprüft sind. | Las fotos aparecen aquí cuando los relojes hayan llegado y estén revisados. | Les photos apparaissent ici une fois les montres arrivées et vérifiées.
We are checking the watches now. The pictures we take appear here when we ask you to confirm them. | Stiamo controllando gli orologi. Le foto appaiono qui quando Le chiederemo di confermarle. | Wir prüfen die Uhren gerade. Unsere Bilder erscheinen hier, wenn wir Sie um Bestätigung bitten. | Estamos revisando los relojes. Las fotos aparecen aquí cuando le pidamos que las confirme. | Nous vérifions les montres. Nos photos apparaîtront ici quand nous vous demanderons de les confirmer.
The pictures we take of this watch appear here when we ask you to confirm them. | Le foto di questo orologio appaiono qui quando Le chiederemo di confermarle. | Unsere Bilder dieser Uhr erscheinen hier, wenn wir Sie um Bestätigung bitten. | Las fotos de este reloj aparecen aquí cuando le pidamos que las confirme. | Nos photos de cette montre apparaîtront ici quand nous vous demanderons de les confirmer.
Pictures come after our check | Le foto arrivano dopo il controllo | Bilder folgen nach unserer Prüfung | Las fotos llegan tras la revisión | Les photos viennent après notre vérification
Pictures of this watch | Foto di questo orologio | Bilder dieser Uhr | Fotos de este reloj | Photos de cette montre
Pictures of the box | Foto del pacco | Bilder des Pakets | Fotos del paquete | Photos du colis
No pictures of this watch yet. | Ancora nessuna foto di questo orologio. | Noch keine Bilder dieser Uhr. | Aún no hay fotos de este reloj. | Pas encore de photo de cette montre.
No pictures yet. | Ancora nessuna foto. | Noch keine Bilder. | Aún no hay fotos. | Pas encore de photo.
No picture yet | Ancora nessuna foto | Noch kein Bild | Aún sin foto | Pas encore de photo
{#0} on file | {#0} archiviate | {#0} vorhanden | {#0} guardadas | {#0} au dossier
Catalogue picture | Foto di catalogo | Katalogbild | Foto de catálogo | Photo de catalogue
Sent by you | Inviata da Lei | Von Ihnen gesendet | Enviada por usted | Envoyée par vous
Watch picture | Foto dell’orologio | Bild der Uhr | Foto del reloj | Photo de la montre
Inspection | Controllo | Prüfung | Revisión | Inspection
Watch check | Controllo dell’orologio | Prüfung der Uhr | Revisión del reloj | Vérification de la montre
Pictures of the check | Foto del controllo | Bilder der Prüfung | Fotos de la revisión | Photos de la vérification
What you checked | Cosa è stato controllato | Was geprüft wurde | Qué se revisó | Ce qui a été vérifié
Recorded | Registrato | Erfasst | Registrado | Enregistré
Watch condition | Condizioni dell’orologio | Zustand der Uhr | Estado del reloj | État de la montre
Condition | Condizioni | Zustand | Estado | État
Condition notes | Note sulle condizioni | Anmerkungen zum Zustand | Notas sobre el estado | Notes sur l’état
Unworn | Mai indossato | Ungetragen | Sin usar | Non portée
Worn | Indossato | Getragen | Usado | Portée
Scratches | Graffi | Kratzer | Arañazos | Rayures
Not checked yet | Non ancora controllato | Noch nicht geprüft | Sin revisar aún | Pas encore vérifié
Being checked | In controllo | Wird geprüft | En revisión | En cours de vérification
After inspection | Dopo il controllo | Nach der Prüfung | Tras la revisión | Après l’inspection
Our inspection of this watch, with pictures, appears here when we ask you to confirm it. | Il nostro controllo, con le foto, appare qui quando Le chiederemo di confermarlo. | Unsere Prüfung dieser Uhr mit Bildern erscheint hier, wenn wir Sie um Bestätigung bitten. | Nuestra revisión de este reloj, con fotos, aparece aquí cuando le pidamos que la confirme. | Notre inspection de cette montre, avec photos, apparaîtra ici quand nous vous demanderons de la confirmer.
Received items | Cosa abbiamo ricevuto | Was wir erhalten haben | Lo que hemos recibido | Éléments reçus
What we received | Cosa abbiamo ricevuto | Was wir erhalten haben | Lo que hemos recibido | Ce que nous avons reçu
We are still checking this watch. Everything we received is listed here when we ask you to confirm it. | Stiamo ancora controllando questo orologio. Tutto ciò che abbiamo ricevuto apparirà qui quando Le chiederemo di confermarlo. | Wir prüfen diese Uhr noch. Alles, was wir erhalten haben, steht hier, wenn wir Sie um Bestätigung bitten. | Aún estamos revisando este reloj. Todo lo recibido aparecerá aquí cuando le pidamos que lo confirme. | Nous vérifions encore cette montre. Tout ce que nous avons reçu sera listé ici quand nous vous demanderons de le confirmer.
You told us you are sending | Ci ha detto che invia | Sie haben angegeben, Folgendes zu senden | Nos dijo que envía | Vous nous avez dit envoyer
None recorded. | Niente registrato. | Nichts erfasst. | Nada registrado. | Rien d’enregistré.
Not received | Non ricevuto | Nicht erhalten | No recibido | Non reçu
All received | Tutto ricevuto | Alles erhalten | Todo recibido | Tout est reçu
Watch only | Solo l’orologio | Nur die Uhr | Solo el reloj | Montre seule
Came with it | Arrivato insieme | Kam mit | Venía con él | Livré avec
Box | Scatola | Box | Caja | Boîte
Original box | Scatola originale | Originalbox | Caja original | Boîte d’origine
Warranty Card | Garanzia | Garantiekarte | Tarjeta de garantía | Carte de garantie
Warranty card | Garanzia | Garantiekarte | Tarjeta de garantía | Carte de garantie
Warranty Sheet | Foglio di garanzia | Garantieblatt | Hoja de garantía | Feuille de garantie
Booklet | Libretto | Heft | Libreto | Livret
Booklets | Libretti | Hefte | Libretos | Livrets
Booklet Box | Scatola dei libretti | Box für Hefte | Caja de libretos | Boîte à livrets
Extra links | Maglie extra | Zusätzliche Glieder | Eslabones extra | Maillons supplémentaires
Hang tag | Cartellino | Anhänger | Etiqueta colgante | Étiquette
Travel pouch | Custodia da viaggio | Reiseetui | Estuche de viaje | Étui de voyage
Pouch | Custodia | Etui | Estuche | Pochette
Green Tag | Cartellino verde | Grüner Anhänger | Etiqueta verde | Étiquette verte
White Tag | Cartellino bianco | Weißer Anhänger | Etiqueta blanca | Étiquette blanche
Strap | Cinturino | Armband | Correa | Bracelet
Tool | Attrezzo | Werkzeug | Herramienta | Outil
Tools | Attrezzi | Werkzeuge | Herramientas | Outils
Insurance | Assicurazione | Versicherung | Seguro | Assurance
Insurance not recorded | Assicurazione non registrata | Versicherung nicht erfasst | Seguro no registrado | Assurance non enregistrée
Not booked | Non prenotato | Nicht gebucht | Sin reservar | Non réservé
No address on file | Nessun indirizzo registrato | Keine Adresse hinterlegt | Sin dirección registrada | Aucune adresse enregistrée
Shipment cost | Costo della spedizione | Kosten der Sendung | Coste del envío | Coût de l’envoi
Shipment costs | Costi della spedizione | Kosten der Sendung | Costes del envío | Coûts de l’envoi
Discount | Sconto | Rabatt | Descuento | Remise
Shipment cost per watch | Costo per orologio | Kosten pro Uhr | Coste por reloj | Coût par montre
What this shipment costs, watch by watch. | Quanto costa questa spedizione, orologio per orologio. | Was diese Sendung kostet, Uhr für Uhr. | Lo que cuesta este envío, reloj por reloj. | Ce que coûte cet envoi, montre par montre.
What your watches on this shipment cost. | Quanto costano i Suoi orologi in questa spedizione. | Was Ihre Uhren in dieser Sendung kosten. | Lo que cuestan sus relojes en este envío. | Ce que coûtent vos montres dans cet envoi.
Your costs | I Suoi costi | Ihre Kosten | Sus costes | Vos coûts
Total cost | Costo totale | Gesamtkosten | Coste total | Coût total
Paid | Pagato | Bezahlt | Pagado | Payé
Remaining | Restante | Offen | Restante | Restant
Rounded off | Arrotondamento | Abgerundet | Redondeo | Arrondi
Paid {0} | Pagato {0} | Bezahlt {0} | Pagado {0} | Payé {0}
Remaining {0} | Restante {0} | Offen {0} | Restante {0} | Restant {0}
Discount −{0} | Sconto −{0} | Rabatt −{0} | Descuento −{0} | Remise −{0}
You pay {0} | Paga {0} | Sie zahlen {0} | Paga {0} | Vous payez {0}
{0} in your credit | {0} a Suo credito | {0} Guthaben | {0} a su favor | {0} à votre crédit
Total cost of this shipment | Costo totale di questa spedizione | Gesamtkosten dieser Sendung | Coste total de este envío | Coût total de cet envoi
Total cost of your shipments | Costo totale delle Sue spedizioni | Gesamtkosten Ihrer Sendungen | Coste total de sus envíos | Coût total de vos envois
Your part of the cost | La Sua parte del costo | Ihr Teil der Kosten | Su parte del coste | Votre part du coût
Your part of this shipment | La Sua parte di questa spedizione | Ihr Teil dieser Sendung | Su parte de este envío | Votre part de cet envoi
We will confirm this price with you directly before the shipment is packed. | Confermeremo questo prezzo direttamente con Lei prima di imballare. | Wir klären diesen Preis direkt mit Ihnen, bevor wir verpacken. | Confirmaremos este precio con usted antes de embalar. | Nous confirmerons ce prix avec vous avant l’emballage.
To be confirmed with you | Da confermare con Lei | Wird mit Ihnen geklärt | Por confirmar con usted | À confirmer avec vous
These costs were approved | Questi costi sono stati approvati | Diese Kosten wurden genehmigt | Estos costes fueron aprobados | Ces coûts ont été approuvés
Approved by you | Approvato da Lei | Von Ihnen genehmigt | Aprobado por usted | Approuvé par vous
Not approved | Non approvato | Nicht genehmigt | No aprobado | Non approuvé
Not quoted yet | Prezzo non ancora indicato | Noch kein Preis | Aún sin precio | Pas encore de prix
No cost yet | Ancora nessun costo | Noch keine Kosten | Aún sin coste | Pas encore de coût
No price yet | Ancora nessun prezzo | Noch kein Preis | Aún sin precio | Pas encore de prix
To be confirmed | Da confermare | Wird noch bestätigt | Por confirmar | À confirmer
In the shipment total | Nel totale della spedizione | Im Gesamtpreis der Sendung | En el total del envío | Dans le total de l’envoi
For the whole shipment | Per tutta la spedizione | Für die ganze Sendung | Para todo el envío | Pour tout l’envoi
We show the price here as soon as it is set. You have nothing to pay for this shipment right now. | Mostriamo qui il prezzo appena è definito. Per ora non deve pagare nulla per questa spedizione. | Der Preis erscheint hier, sobald er feststeht. Im Moment haben Sie für diese Sendung nichts zu zahlen. | Mostramos aquí el precio en cuanto se fije. Ahora mismo no tiene nada que pagar por este envío. | Le prix s’affiche ici dès qu’il est fixé. Vous n’avez rien à payer pour cet envoi pour l’instant.
Your quotation | Il Suo preventivo | Ihr Kostenvoranschlag | Su presupuesto | Votre devis
Estimate | Stima | Schätzung | Estimación | Estimation
This quotation will be revised by the admin. | Questo preventivo sarà rivisto da noi. | Dieser Kostenvoranschlag wird von uns noch geprüft. | Revisaremos este presupuesto. | Ce devis sera revu par nos soins.
This is the cost of your shipment based on the values you put. The actual cost will be here once the shipment is inspected by the shipment provider. | È il costo stimato in base ai valori indicati. Il costo reale apparirà qui dopo il controllo della spedizione. | Das sind die Kosten nach den von Ihnen angegebenen Werten. Die tatsächlichen Kosten stehen hier nach der Prüfung. | Es el coste según los valores que indicó. El coste real aparecerá aquí tras la revisión. | C’est le coût selon les valeurs indiquées. Le coût réel apparaîtra ici après l’inspection.
Costs and payments | Costi e pagamenti | Kosten und Zahlungen | Costes y pagos | Coûts et paiements
Every shipment you have sent with us, what each watch cost to move, and what is still to pay. | Ogni spedizione fatta con noi, quanto è costato ogni orologio e quanto resta da pagare. | Jede Sendung mit uns, was jede Uhr gekostet hat und was noch offen ist. | Cada envío realizado con nosotros, lo que costó cada reloj y lo que falta por pagar. | Chaque envoi effectué avec nous, le coût de chaque montre et ce qui reste à payer.
Paid so far | Pagato finora | Bisher bezahlt | Pagado hasta ahora | Payé à ce jour
Still to pay | Ancora da pagare | Noch zu zahlen | Pendiente de pago | Reste à payer
Balance | Saldo | Saldo | Saldo | Solde
We do not pack a shipment until you have approved what it will cost. | Non imballiamo finché non ha approvato il costo. | Wir verpacken erst, wenn Sie die Kosten genehmigt haben. | No embalamos hasta que haya aprobado el coste. | Nous n’emballons qu’après votre accord sur le coût.
We hold | Teniamo ferma | Wir halten | Retenemos | Nous gardons
until you have approved what the shipment costs. | finché non ha approvato il costo della spedizione. | zurück, bis Sie die Kosten der Sendung genehmigt haben. | hasta que haya aprobado el coste del envío. | jusqu’à votre accord sur le coût de l’envoi.
Your invoices | Le Sue fatture | Ihre Rechnungen | Sus facturas | Vos factures
Cost by shipment | Costo per spedizione | Kosten je Sendung | Coste por envío | Coût par envoi
Cost by watch | Costo per orologio | Kosten je Uhr | Coste por reloj | Coût par montre
Each watch shows its own cost here once we have inspected it. | Ogni orologio mostra qui il suo costo dopo il controllo. | Nach unserer Prüfung steht hier der Preis jeder Uhr. | Cada reloj muestra aquí su coste tras la revisión. | Le coût de chaque montre s’affiche ici après notre inspection.
What you have paid | Cosa ha pagato | Was Sie bezahlt haben | Lo que ha pagado | Ce que vous avez payé
How you have paid | Come ha pagato | Wie Sie bezahlt haben | Cómo ha pagado | Comment vous avez payé
Payments we receive from you are listed here with the method you used. | I pagamenti ricevuti sono elencati qui con il metodo usato. | Ihre Zahlungen stehen hier mit der gewählten Zahlungsart. | Los pagos que recibimos aparecen aquí con el método usado. | Vos paiements reçus sont listés ici avec le moyen utilisé.
What it was | Cos’era | Wofür | Qué fue | De quoi il s’agit
Payment received | Pagamento ricevuto | Zahlung erhalten | Pago recibido | Paiement reçu
Nothing received yet. | Ancora niente ricevuto. | Noch nichts erhalten. | Aún no se ha recibido nada. | Rien reçu pour l’instant.
Bank transfer | Bonifico | Überweisung | Transferencia bancaria | Virement bancaire
Cash | Contanti | Bar | Efectivo | Espèces
Card | Carta | Karte | Tarjeta | Carte
Shipment wallet | Portafoglio spedizioni | Versandguthaben | Monedero de envíos | Portefeuille d’envoi
Shipping costs are charged here per watch. Keep it funded so deliveries are never held. | I costi di spedizione sono addebitati qui per ogni orologio. Lo tenga carico, così le consegne non si fermano mai. | Versandkosten werden hier pro Uhr belastet. Halten Sie genug Guthaben, damit keine Zustellung wartet. | Los gastos de envío se cargan aquí por reloj. Manténgalo con saldo para que ninguna entrega se retrase. | Les frais d’envoi sont débités ici par montre. Gardez-le approvisionné pour qu’aucune livraison ne soit retardée.
Available | Disponibile | Verfügbar | Disponible | Disponible
Pending charges | Addebiti in sospeso | Offene Belastungen | Cargos pendientes | Débits en attente
after pending charges | dopo gli addebiti in sospeso | nach offenen Belastungen | tras los cargos pendientes | après débits en attente
Spent on shipping, all time | Speso in spedizioni, in totale | Versandkosten insgesamt | Gastado en envíos, en total | Dépensé en envois, au total
No overdue shipping. | Nessun pagamento in ritardo. | Keine offenen Versandkosten. | Sin pagos atrasados. | Aucun retard de paiement.
Your balance is {0} short of the pending charges. | Al Suo saldo mancano {0} per gli addebiti in sospeso. | Ihrem Guthaben fehlen {0} für die offenen Belastungen. | A su saldo le faltan {0} para los cargos pendientes. | Il manque {0} à votre solde pour les débits en attente.
You owe {0}. See what it is for under Costs. | Deve {0}. Veda il dettaglio in Costi. | Sie schulden {0}. Wofür, steht unter Kosten. | Debe {0}. Vea el detalle en Costes. | Vous devez {0}. Voyez le détail sous Coûts.
You owe | Da pagare | Offen | Debe | Vous devez
Statement | Movimenti | Kontoauszug | Movimientos | Relevé
Top up | Ricarica | Aufladung | Recarga | Recharge
Wallet top up | Ricarica del portafoglio | Guthaben aufgeladen | Recarga del monedero | Recharge du portefeuille
No wallet activity yet. | Ancora nessun movimento. | Noch keine Bewegungen. | Aún no hay movimientos. | Aucun mouvement pour l’instant.
To add funds, contact us and send the payment the way we agreed. Your balance updates here as soon as we record it. | Per ricaricare ci contatti e invii il pagamento come concordato. Il saldo si aggiorna appena lo registriamo. | Zum Aufladen melden Sie sich bei uns und zahlen wie vereinbart. Ihr Guthaben ändert sich hier, sobald wir es verbucht haben. | Para recargar, contáctenos y envíe el pago como acordamos. Su saldo se actualiza en cuanto lo registremos. | Pour recharger, contactez-nous et payez comme convenu. Votre solde est mis à jour dès l’enregistrement.
Quote your client number | Indichi il Suo numero cliente | Geben Sie Ihre Kundennummer an | Indique su número de cliente | Indiquez votre numéro client
Quote your client number {0} with every payment. | Indichi il numero cliente {0} in ogni pagamento. | Geben Sie bei jeder Zahlung die Kundennummer {0} an. | Indique su número de cliente {0} en cada pago. | Indiquez votre numéro client {0} à chaque paiement.
with every payment. | in ogni pagamento. | bei jeder Zahlung. | en cada pago. | à chaque paiement.
Air waybill, insurance and customs papers appear here when we add them. | Lettera di vettura, assicurazione e documenti doganali appaiono qui quando li aggiungiamo. | Luftfrachtbrief, Versicherung und Zollpapiere erscheinen hier, sobald wir sie hinzufügen. | La guía aérea, el seguro y los papeles de aduana aparecen aquí cuando los añadimos. | Lettre de transport, assurance et papiers de douane apparaissent ici dès que nous les ajoutons.
Air waybill | Lettera di vettura | Luftfrachtbrief | Guía aérea | Lettre de transport aérien
Transport document | Documento di trasporto | Transportdokument | Documento de transporte | Document de transport
Authority letter | Lettera di autorizzazione | Vollmacht | Carta de autorización | Lettre d’autorisation
Proforma invoice | Fattura proforma | Proformarechnung | Factura proforma | Facture pro forma
Real invoice | Fattura | Rechnung | Factura | Facture
Customs paper | Documento doganale | Zollpapier | Papel de aduana | Papier de douane
No documents yet. | Ancora nessun documento. | Noch keine Dokumente. | Aún no hay documentos. | Pas encore de document.
No documents yet. They appear here as soon as we add them to one of your shipments. | Ancora nessun documento. Appaiono qui appena li aggiungiamo a una Sua spedizione. | Noch keine Dokumente. Sie erscheinen hier, sobald wir sie einer Ihrer Sendungen hinzufügen. | Aún no hay documentos. Aparecen aquí en cuanto los añadimos a uno de sus envíos. | Pas encore de document. Ils apparaissent ici dès que nous les ajoutons à l’un de vos envois.
About your documents | I Suoi documenti | Zu Ihren Dokumenten | Sobre sus documentos | À propos de vos documents
Every document carries your client number | Ogni documento riporta il Suo numero cliente | Jedes Dokument trägt Ihre Kundennummer | Cada documento lleva su número de cliente | Chaque document porte votre numéro client
and the watch number, so it can always be matched to the right piece. | e il numero dell’orologio, così è sempre abbinato al pezzo giusto. | und die Uhrnummer, damit er immer zum richtigen Stück passt. | y el número del reloj, para asociarlo siempre a la pieza correcta. | et le numéro de la montre, pour toujours le rattacher à la bonne pièce.
Missing a paper? Contact us and we will add it to the shipment. | Manca un documento? Ci contatti e lo aggiungeremo. | Fehlt ein Papier? Melden Sie sich, wir fügen es hinzu. | ¿Falta un papel? Contáctenos y lo añadiremos al envío. | Il manque un papier ? Contactez-nous et nous l’ajouterons.
Papers | Documenti | Papiere | Papeles | Papiers
History | Storia | Verlauf | Historial | Historique
History of this watch | Storia di questo orologio | Verlauf dieser Uhr | Historial de este reloj | Historique de cette montre
With us once | È stato da noi una volta | Einmal bei uns | Con nosotros una vez | Passée une fois chez nous
With us {#0} times | È stato da noi {#0} volte | {#0}-mal bei uns | Con nosotros {#0} veces | Passée {#0} fois chez nous
Save as PDF or print | Salva in PDF o stampa | Als PDF speichern oder drucken | Guardar como PDF o imprimir | Enregistrer en PDF ou imprimer
There is no price on this page, so you can give it to a buyer. | In questa pagina non c’è alcun prezzo, quindi può darla a un acquirente. | Auf dieser Seite steht kein Preis, Sie können sie also einem Käufer geben. | En esta página no hay precios, así que puede dársela a un comprador. | Aucun prix ne figure sur cette page, vous pouvez donc la donner à un acheteur.
About this page | Informazioni su questa pagina | Über diese Seite | Sobre esta página | À propos de cette page
Change password | Cambia password | Passwort ändern | Cambiar contraseña | Changer le mot de passe
Current password | Password attuale | Aktuelles Passwort | Contraseña actual | Mot de passe actuel
Temporary password you were given | Password provvisoria ricevuta | Ihr vorläufiges Passwort | Contraseña temporal que le dimos | Mot de passe provisoire reçu
New password | Nuova password | Neues Passwort | Contraseña nueva | Nouveau mot de passe
New password, at least 8 characters | Nuova password, almeno 8 caratteri | Neues Passwort, mindestens 8 Zeichen | Contraseña nueva, al menos 8 caracteres | Nouveau mot de passe, au moins 8 caractères
Repeat new password | Ripeta la nuova password | Neues Passwort wiederholen | Repita la contraseña nueva | Répétez le nouveau mot de passe
Save password | Salva password | Passwort speichern | Guardar contraseña | Enregistrer
Saving a new password signs out your other devices. | Salvando la nuova password gli altri dispositivi vengono scollegati. | Beim Speichern werden Ihre anderen Geräte abgemeldet. | Al guardar la contraseña nueva se cierra la sesión en sus otros dispositivos. | L’enregistrement déconnecte vos autres appareils.
Welcome. Please choose your own password before you continue. | Benvenuto. Scelga la Sua password prima di continuare. | Willkommen. Bitte wählen Sie zuerst Ihr eigenes Passwort. | Bienvenido. Elija su propia contraseña antes de continuar. | Bienvenue. Choisissez votre propre mot de passe avant de continuer.
Your current password is not correct. | La password attuale non è corretta. | Ihr aktuelles Passwort ist nicht richtig. | Su contraseña actual no es correcta. | Votre mot de passe actuel est incorrect.
Choose a new password of at least 8 characters. | Scelga una nuova password di almeno 8 caratteri. | Wählen Sie ein neues Passwort mit mindestens 8 Zeichen. | Elija una contraseña nueva de al menos 8 caracteres. | Choisissez un nouveau mot de passe d’au moins 8 caractères.
Choose a password of at least 8 characters. | Scelga una password di almeno 8 caratteri. | Wählen Sie ein Passwort mit mindestens 8 Zeichen. | Elija una contraseña de al menos 8 caracteres. | Choisissez un mot de passe d’au moins 8 caractères.
The two new passwords do not match. | Le due nuove password non coincidono. | Die beiden neuen Passwörter stimmen nicht überein. | Las dos contraseñas nuevas no coinciden. | Les deux nouveaux mots de passe ne correspondent pas.
The two passwords do not match. | Le due password non coincidono. | Die beiden Passwörter stimmen nicht überein. | Las dos contraseñas no coinciden. | Les deux mots de passe ne correspondent pas.
The new password must be different from the current one. | La nuova password deve essere diversa da quella attuale. | Das neue Passwort muss sich vom aktuellen unterscheiden. | La contraseña nueva debe ser distinta de la actual. | Le nouveau mot de passe doit être différent de l’actuel.
Password changed. Other devices were signed out. | Password cambiata. Gli altri dispositivi sono stati scollegati. | Passwort geändert. Andere Geräte wurden abgemeldet. | Contraseña cambiada. Se cerró la sesión en otros dispositivos. | Mot de passe changé. Les autres appareils ont été déconnectés.
Emails about your watches | Email sui Suoi orologi | E-Mails zu Ihren Uhren | Correos sobre sus relojes | E-mails sur vos montres
We write when they arrive, when we need your answer, when they leave and when they are delivered. | Le scriviamo quando arrivano, quando serve una Sua risposta, quando partono e quando sono consegnati. | Wir schreiben, wenn sie ankommen, wenn wir Ihre Antwort brauchen, wenn sie abgehen und wenn sie zugestellt sind. | Le escribimos cuando llegan, cuando necesitamos su respuesta, cuando salen y cuando se entregan. | Nous écrivons à leur arrivée, quand il nous faut votre réponse, à leur départ et à leur livraison.
They are on | Sono attive | Sie sind an | Están activados | Ils sont activés
They are off | Sono disattivate | Sie sind aus | Están desactivados | Ils sont désactivés
Switch them on | Attiva | Einschalten | Activar | Activer
Switch them off | Disattiva | Ausschalten | Desactivar | Désactiver
Saved. | Salvato. | Gespeichert. | Guardado. | Enregistré.
Signed in on | Accesso eseguito su | Angemeldet auf | Sesión iniciada en | Connecté sur
Your account can be open on several devices. End any you do not recognise. | Il Suo account può essere aperto su più dispositivi. Chiuda quelli che non riconosce. | Ihr Konto kann auf mehreren Geräten offen sein. Beenden Sie jedes, das Sie nicht kennen. | Su cuenta puede estar abierta en varios dispositivos. Cierre los que no reconozca. | Votre compte peut être ouvert sur plusieurs appareils. Fermez ceux que vous ne reconnaissez pas.
Sign this device out? | Scollegare questo dispositivo? | Dieses Gerät abmelden? | ¿Cerrar la sesión en este dispositivo? | Déconnecter cet appareil ?
Yes, sign out | Sì, scollega | Ja, abmelden | Sí, cerrar | Oui, déconnecter
End | Chiudi | Beenden | Cerrar | Fermer
Session ended. | Sessione chiusa. | Sitzung beendet. | Sesión cerrada. | Session fermée.
{0} on your phone | {0} sul Suo telefono | {0} auf Ihrem Telefon | {0} en su teléfono | {0} sur votre téléphone
Its own icon, opens like an app. Free, no store needed. | Ha la sua icona e si apre come un’app. Gratis, senza store. | Eigenes Symbol, öffnet sich wie eine App. Kostenlos, ohne Store. | Con su propio icono, se abre como una app. Gratis, sin tienda. | Sa propre icône, s’ouvre comme une app. Gratuit, sans boutique.
Code to scan with your phone | Codice da scansionare con il telefono | Code zum Scannen mit dem Telefon | Código para escanear con el teléfono | Code à scanner avec le téléphone
Scan this with your phone | Lo scansioni con il telefono | Mit dem Telefon scannen | Escanéelo con el teléfono | Scannez ceci avec votre téléphone
Open the camera, point it here and press the link. | Apra la fotocamera, la punti qui e prema il link. | Kamera öffnen, hierher halten und auf den Link drücken. | Abra la cámara, apunte aquí y pulse el enlace. | Ouvrez l’appareil photo, visez ici et appuyez sur le lien.
Add it to this device | Aggiungi a questo dispositivo | Zu diesem Gerät hinzufügen | Añadir a este dispositivo | Ajouter à cet appareil
iPhone, in Safari | iPhone, in Safari | iPhone, in Safari | iPhone, en Safari | iPhone, dans Safari
Android, in Chrome | Android, in Chrome | Android, in Chrome | Android, en Chrome | Android, dans Chrome
Press the Share button. | Prema il pulsante Condividi. | Drücken Sie auf Teilen. | Pulse el botón Compartir. | Appuyez sur Partager.
Press Add to Home Screen. | Prema Aggiungi alla schermata Home. | Drücken Sie auf Zum Home-Bildschirm. | Pulse Añadir a pantalla de inicio. | Appuyez sur Sur l’écran d’accueil.
Press Add. | Prema Aggiungi. | Drücken Sie auf Hinzufügen. | Pulse Añadir. | Appuyez sur Ajouter.
Press the three dots at the top. | Prema i tre puntini in alto. | Drücken Sie oben auf die drei Punkte. | Pulse los tres puntos de arriba. | Appuyez sur les trois points en haut.
Press Add to home screen, or Install app. | Prema Aggiungi a schermata Home, o Installa app. | Drücken Sie auf Zum Startbildschirm oder App installieren. | Pulse Añadir a pantalla de inicio o Instalar app. | Appuyez sur Ajouter à l’écran d’accueil ou Installer l’application.
Press Install. | Prema Installa. | Drücken Sie auf Installieren. | Pulse Instalar. | Appuyez sur Installer.
Every watch, every step, on one board. | Ogni orologio, ogni passaggio, in un solo posto. | Jede Uhr, jeder Schritt, an einem Ort. | Cada reloj, cada paso, en un solo lugar. | Chaque montre, chaque étape, au même endroit.
Collect, track and deliver with a unique number for every client and every watch. Admins run the board, clients follow their own shipments. | Ritiro, tracking e consegna con un numero unico per ogni cliente e ogni orologio. I clienti seguono le proprie spedizioni. | Abholen, verfolgen und zustellen mit einer eigenen Nummer für jeden Kunden und jede Uhr. Kunden verfolgen ihre eigenen Sendungen. | Recogida, seguimiento y entrega con un número único para cada cliente y cada reloj. Los clientes siguen sus propios envíos. | Collecte, suivi et livraison avec un numéro unique par client et par montre. Les clients suivent leurs propres envois.
The six steps of a shipment | I sei passaggi di una spedizione | Die sechs Schritte einer Sendung | Los seis pasos de un envío | Les six étapes d’un envoi
Live tracking | Tracking in tempo reale | Live-Verfolgung | Seguimiento en vivo | Suivi en direct
Received, inspected, packed, on the way, delivered, with time stamps. | Ricevuto, controllato, imballato, in viaggio, consegnato, con gli orari. | Erhalten, geprüft, verpackt, unterwegs, zugestellt, mit Uhrzeit. | Recibido, revisado, embalado, en camino, entregado, con la hora. | Reçu, vérifié, emballé, en route, livré, avec les heures.
Always on time | Sempre puntuali | Immer pünktlich | Siempre a tiempo | Toujours à l’heure
How long each shipment sits at every stage. | Quanto tempo resta ogni spedizione in ogni fase. | Wie lange jede Sendung bei jedem Schritt steht. | Cuánto tiempo pasa cada envío en cada etapa. | Le temps passé par chaque envoi à chaque étape.
One sign-in for everyone | Un solo accesso per tutti | Eine Anmeldung für alle | Un solo acceso para todos | Un seul accès pour tous
Admin, staff, courier and client roles, several devices at once. | Per il team, i corrieri e i clienti, su più dispositivi insieme. | Für Team, Kuriere und Kunden, auf mehreren Geräten zugleich. | Para el equipo, los mensajeros y los clientes, en varios dispositivos a la vez. | Pour l’équipe, les transporteurs et les clients, sur plusieurs appareils à la fois.
Use the account we gave you. Admins, staff and clients all sign in here. | Usi l’account che Le abbiamo dato. | Nutzen Sie das Konto, das wir Ihnen gegeben haben. | Use la cuenta que le dimos. | Utilisez le compte que nous vous avons donné.
Email | Email | E-Mail | Correo electrónico | E-mail
Password | Password | Passwort | Contraseña | Mot de passe
Your password | La Sua password | Ihr Passwort | Su contraseña | Votre mot de passe
you@company.com | nome@azienda.com | name@firma.com | nombre@empresa.com | nom@societe.com
Stay signed in on this device | Resta collegato su questo dispositivo | Auf diesem Gerät angemeldet bleiben | Mantener la sesión en este dispositivo | Rester connecté sur cet appareil
New here? | Prima volta qui? | Neu hier? | ¿Es nuevo aquí? | Nouveau ici ?
See how it works | Veda come funziona | So funktioniert es | Vea cómo funciona | Voir comment ça marche
or | o | oder | o | ou
get the phone app | scarichi l’app per il telefono | die App fürs Telefon holen | obtenga la app para el teléfono | obtenir l’app pour téléphone
Forgot your password? | Password dimenticata? | Passwort vergessen? | ¿Olvidó su contraseña? | Mot de passe oublié ?
Contact us and we will issue a new one. | Ci contatti e gliene daremo una nuova. | Melden Sie sich bei uns, wir geben Ihnen ein neues. | Contáctenos y le daremos una nueva. | Contactez-nous et nous vous en donnerons un nouveau.
Your client number is on every shipment document we send you. | Il Suo numero cliente è su ogni documento di spedizione che Le inviamo. | Ihre Kundennummer steht auf jedem Versanddokument von uns. | Su número de cliente está en cada documento de envío que le mandamos. | Votre numéro client figure sur chaque document d’envoi.
Forgot your password? Contact us and we will issue a new one. Your client number is on every shipment document we send you. | Password dimenticata? Ci contatti e gliene daremo una nuova. Il Suo numero cliente è su ogni documento di spedizione. | Passwort vergessen? Melden Sie sich bei uns, wir geben Ihnen ein neues. Ihre Kundennummer steht auf jedem Versanddokument. | ¿Olvidó su contraseña? Contáctenos y le daremos una nueva. Su número de cliente está en cada documento de envío. | Mot de passe oublié ? Contactez-nous et nous vous en donnerons un nouveau. Votre numéro client figure sur chaque document d’envoi.
Email or password is not correct. | Email o password non corretta. | E-Mail oder Passwort ist nicht richtig. | El correo o la contraseña no son correctos. | E-mail ou mot de passe incorrect.
Too many attempts. Please wait 15 minutes and try again. | Troppi tentativi. Attenda 15 minuti e riprovi. | Zu viele Versuche. Bitte warten Sie 15 Minuten. | Demasiados intentos. Espere 15 minutos e inténtelo de nuevo. | Trop de tentatives. Attendez 15 minutes et réessayez.
Too many tries. Please wait 15 minutes and try again. | Troppi tentativi. Attenda 15 minuti e riprovi. | Zu viele Versuche. Bitte warten Sie 15 Minuten. | Demasiados intentos. Espere 15 minutos e inténtelo de nuevo. | Trop de tentatives. Attendez 15 minutes et réessayez.
This account is suspended. Please contact us. | Questo account è sospeso. Ci contatti. | Dieses Konto ist gesperrt. Bitte melden Sie sich bei uns. | Esta cuenta está suspendida. Contáctenos. | Ce compte est suspendu. Contactez-nous.
Type your email. We send you a link to choose a new one. | Scriva la Sua email. Le inviamo un link per sceglierne una nuova. | Geben Sie Ihre E-Mail ein. Wir senden Ihnen einen Link für ein neues. | Escriba su correo. Le enviamos un enlace para elegir una nueva. | Saisissez votre e-mail. Nous vous envoyons un lien pour en choisir un nouveau.
Send me the link | Inviami il link | Link senden | Enviarme el enlace | Envoyez-moi le lien
Back to sign in | Torna all’accesso | Zurück zur Anmeldung | Volver al inicio de sesión | Retour à la connexion
Back to the board | Torna al portale | Zurück zum Portal | Volver al portal | Retour au portail
At least 8 characters. Your other devices are signed out. | Almeno 8 caratteri. Gli altri dispositivi vengono scollegati. | Mindestens 8 Zeichen. Ihre anderen Geräte werden abgemeldet. | Al menos 8 caracteres. Se cierra la sesión en sus otros dispositivos. | Au moins 8 caractères. Vos autres appareils sont déconnectés.
Look in your email | Controlli la Sua email | Sehen Sie in Ihre E-Mails | Mire su correo | Regardez vos e-mails
If there is an account with that email, a link is on its way. It works for one hour. Look in spam too. | Se esiste un account con quell’email, il link è in arrivo. Vale un’ora. Controlli anche lo spam. | Wenn es ein Konto mit dieser E-Mail gibt, ist ein Link unterwegs. Er gilt eine Stunde. Sehen Sie auch im Spam nach. | Si existe una cuenta con ese correo, el enlace está en camino. Vale una hora. Mire también en spam. | S’il existe un compte avec cet e-mail, un lien est en route. Il est valable une heure. Regardez aussi les spams.
This link has ended | Questo link è scaduto | Dieser Link ist abgelaufen | Este enlace ha caducado | Ce lien a expiré
It works once, and only for one hour. Ask for a new one. | Funziona una sola volta, per un’ora. Ne chieda uno nuovo. | Er gilt einmal und nur eine Stunde. Fordern Sie einen neuen an. | Funciona una sola vez, durante una hora. Pida uno nuevo. | Il fonctionne une seule fois, pendant une heure. Demandez-en un nouveau.
Ask for a new link | Chiedi un nuovo link | Neuen Link anfordern | Pedir un enlace nuevo | Demander un nouveau lien
Your new password is saved. Sign in with it. | La nuova password è salvata. Acceda con quella. | Ihr neues Passwort ist gespeichert. Melden Sie sich damit an. | Su contraseña nueva está guardada. Inicie sesión con ella. | Votre nouveau mot de passe est enregistré. Connectez-vous avec.
Not found | Non trovato | Nicht gefunden | No encontrado | Introuvable
That page does not exist. | Questa pagina non esiste. | Diese Seite gibt es nicht. | Esa página no existe. | Cette page n’existe pas.
No access | Accesso negato | Kein Zugriff | Sin acceso | Accès refusé
Your account does not have access to this page. | Il Suo account non ha accesso a questa pagina. | Ihr Konto hat keinen Zugriff auf diese Seite. | Su cuenta no tiene acceso a esta página. | Votre compte n’a pas accès à cette page.
Something went wrong | Qualcosa è andato storto | Etwas ist schiefgelaufen | Algo ha salido mal | Une erreur s’est produite
The action could not be completed. Please go back and try again. | L’operazione non è riuscita. Torni indietro e riprovi. | Das hat nicht geklappt. Bitte gehen Sie zurück und versuchen Sie es erneut. | No se pudo completar. Vuelva atrás e inténtelo de nuevo. | L’action n’a pas abouti. Revenez en arrière et réessayez.
Upload problem | Problema di caricamento | Problem beim Hochladen | Problema al subir | Problème d’envoi du fichier
The file could not be uploaded (limit 15 MB per file). | Il file non è stato caricato (massimo 15 MB per file). | Die Datei konnte nicht hochgeladen werden (höchstens 15 MB pro Datei). | No se pudo subir el archivo (máximo 15 MB por archivo). | Le fichier n’a pas pu être envoyé (15 Mo au maximum par fichier).
Thank you, approved. We will pack your shipment and send it on. | Grazie, approvato. Imballeremo e spediremo la Sua spedizione. | Danke, genehmigt. Wir verpacken und versenden Ihre Sendung. | Gracias, aprobado. Embalaremos y enviaremos su envío. | Merci, c’est approuvé. Nous emballons et expédions votre envoi.
Thank you. We will send you the price to approve before we pack. | Grazie. Le invieremo il prezzo da approvare prima di imballare. | Danke. Wir senden Ihnen vor dem Verpacken den Preis zur Genehmigung. | Gracias. Le enviaremos el precio para aprobar antes de embalar. | Merci. Nous vous enverrons le prix à approuver avant l’emballage.
There is nothing waiting for your approval on this shipment. | In questa spedizione non c’è nulla da approvare. | Bei dieser Sendung wartet nichts auf Ihre Genehmigung. | En este envío no hay nada pendiente de aprobar. | Rien n’attend votre accord pour cet envoi.
We have your reason and will look into it. You will be asked to confirm again. | Abbiamo ricevuto il Suo motivo e verificheremo. Le chiederemo di confermare di nuovo. | Wir haben Ihren Grund erhalten und gehen ihm nach. Danach bitten wir Sie erneut um Bestätigung. | Hemos recibido su motivo y lo revisaremos. Le pediremos que confirme de nuevo. | Nous avons bien reçu votre motif et allons vérifier. Nous vous demanderons de confirmer à nouveau.
How to follow your watches | Come seguire i Suoi orologi | So verfolgen Sie Ihre Uhren | Cómo seguir sus relojes | Comment suivre vos montres
Six short steps, from sending us a watch to seeing it arrive. | Sei brevi passaggi, dall’invio di un orologio al suo arrivo. | Sechs kurze Schritte, vom Einsenden einer Uhr bis zur Ankunft. | Seis pasos cortos, desde enviarnos un reloj hasta verlo llegar. | Six étapes courtes, de l’envoi d’une montre à son arrivée.
Follow the numbers. Below them are short answers to common questions. | Segua i numeri. Sotto trova brevi risposte alle domande più comuni. | Folgen Sie den Nummern. Darunter stehen kurze Antworten auf häufige Fragen. | Siga los números. Debajo hay respuestas breves a preguntas comunes. | Suivez les numéros. En dessous, de courtes réponses aux questions fréquentes.
Type the email and the password we sent you. | Scriva l’email e la password che Le abbiamo inviato. | Geben Sie die E-Mail und das Passwort ein, die Sie von uns haben. | Escriba el correo y la contraseña que le enviamos. | Saisissez l’e-mail et le mot de passe que nous vous avons envoyés.
The first time, you choose your own password. | La prima volta sceglie la Sua password. | Beim ersten Mal wählen Sie Ihr eigenes Passwort. | La primera vez elige su propia contraseña. | La première fois, vous choisissez votre propre mot de passe.
No account yet, or lost your password? Write to us and we send you one. | Non ha un account o ha perso la password? Ci scriva e gliene mandiamo una. | Noch kein Konto oder Passwort verloren? Schreiben Sie uns, wir senden Ihnen eins. | ¿Sin cuenta o perdió la contraseña? Escríbanos y le enviamos una. | Pas de compte ou mot de passe perdu ? Écrivez-nous et nous vous en envoyons un.
Send us your watches | Ci invii i Suoi orologi | Senden Sie uns Ihre Uhren | Envíenos sus relojes | Envoyez-nous vos montres
Press New shipment. | Prema Nuova spedizione. | Drücken Sie auf Neue Sendung. | Pulse Nuevo envío. | Appuyez sur Nouvel envoi.
Say if we collect them or you send them. | Dica se li ritiriamo noi o li spedisce Lei. | Sagen Sie, ob wir abholen oder Sie senden. | Diga si los recogemos o los envía usted. | Dites si nous les collectons ou si vous les envoyez.
Type the watches and press Send the request. | Scriva gli orologi e prema Invia la richiesta. | Geben Sie die Uhren ein und drücken Sie auf Anfrage senden. | Escriba los relojes y pulse Enviar la solicitud. | Saisissez les montres et appuyez sur Envoyer la demande.
Type the address and the watches, then press Send the request. | Scriva l’indirizzo e gli orologi, poi prema Invia la richiesta. | Geben Sie Adresse und Uhren ein und drücken Sie auf Anfrage senden. | Escriba la dirección y los relojes y pulse Enviar la solicitud. | Saisissez l’adresse et les montres, puis appuyez sur Envoyer la demande.
See where they are | Veda dove sono | Sehen Sie, wo sie sind | Vea dónde están | Voyez où elles sont
Look at the pictures and say yes | Guardi le foto e dica sì | Bilder ansehen und Ja sagen | Vea las fotos y diga sí | Regardez les photos et dites oui
We check every watch and take pictures. | Controlliamo ogni orologio e scattiamo foto. | Wir prüfen jede Uhr und machen Bilder. | Revisamos cada reloj y hacemos fotos. | Nous vérifions chaque montre et prenons des photos.
All good? Press Approve. If not, tell us what is wrong. | Tutto bene? Prema Approva. Altrimenti ci dica cosa non va. | Alles gut? Drücken Sie auf Genehmigen. Wenn nicht, sagen Sie uns, was nicht stimmt. | ¿Todo bien? Pulse Aprobar. Si no, díganos qué está mal. | Tout va bien ? Appuyez sur Approuver. Sinon, dites-nous ce qui ne va pas.
Follow it | La segua | Verfolgen | Sígalo | Suivez-le
Open the shipment. It says Your turn at the top. | Apra la spedizione. In alto c’è scritto Tocca a Lei. | Öffnen Sie die Sendung. Oben steht Sie sind dran. | Abra el envío. Arriba pone Su turno. | Ouvrez l’envoi. En haut figure À vous.
Press the button to approve, or tell us what is wrong. | Prema il pulsante per approvare, o ci dica cosa non va. | Drücken Sie zum Genehmigen auf die Taste, oder sagen Sie uns, was nicht stimmt. | Pulse el botón para aprobar, o díganos qué está mal. | Appuyez sur le bouton pour approuver, ou dites-nous ce qui ne va pas.
See what you owe | Veda quanto deve | Sehen Sie, was offen ist | Vea lo que debe | Voyez ce que vous devez
You also see what you paid and what is left. | Vede anche quanto ha pagato e quanto resta. | Sie sehen auch, was bezahlt und was offen ist. | También ve lo que pagó y lo que queda. | Vous voyez aussi ce qui est payé et ce qui reste.
Put it on your phone | Lo metta sul telefono | Aufs Telefon holen | Póngalo en su teléfono | Mettez-le sur votre téléphone
Scan the code with your phone. | Scansioni il codice con il telefono. | Scannen Sie den Code mit dem Telefon. | Escanee el código con el teléfono. | Scannez le code avec votre téléphone.
On the computer, press Get the phone app in the menu. | Sul computer, prema L’app per il telefono nel menu. | Drücken Sie am Computer im Menü auf App fürs Telefon. | En el ordenador, pulse La app para el teléfono en el menú. | Sur l’ordinateur, appuyez sur L’app pour téléphone dans le menu.
Follow the three steps for iPhone or Android. | Segua i tre passaggi per iPhone o Android. | Folgen Sie den drei Schritten für iPhone oder Android. | Siga los tres pasos para iPhone o Android. | Suivez les trois étapes pour iPhone ou Android.
Then open it from your home screen and sign in once. | Poi la apra dalla schermata Home e acceda una volta. | Öffnen Sie sie dann vom Startbildschirm und melden Sie sich einmal an. | Después ábrala desde la pantalla de inicio e inicie sesión una vez. | Ouvrez-la ensuite depuis l’écran d’accueil et connectez-vous une fois.
That is all | È tutto | Das ist alles | Eso es todo | C’est tout
How do I… | Come faccio a… | Wie kann ich … | Cómo puedo… | Comment faire pour…
How do I send you watches? | Come vi invio degli orologi? | Wie sende ich Ihnen Uhren? | ¿Cómo les envío relojes? | Comment vous envoyer des montres ?
Where are my watches? | Dove sono i miei orologi? | Wo sind meine Uhren? | ¿Dónde están mis relojes? | Où sont mes montres ?
Where are my papers? | Dove sono i miei documenti? | Wo sind meine Papiere? | ¿Dónde están mis papeles? | Où sont mes papiers ?
Where are my invoices? | Dove sono le mie fatture? | Wo sind meine Rechnungen? | ¿Dónde están mis facturas? | Où sont mes factures ?
Open Costs. They are under Your invoices. Press one to open it. | Apra Costi. Sono in Le Sue fatture. Ne prema una per aprirla. | Öffnen Sie Kosten. Sie stehen unter Ihre Rechnungen. Drücken Sie auf eine, um sie zu öffnen. | Abra Costes. Están en Sus facturas. Pulse una para abrirla. | Ouvrez Coûts. Elles sont sous Vos factures. Appuyez sur l’une d’elles pour l’ouvrir.
How do I change the language? | Come cambio la lingua? | Wie ändere ich die Sprache? | ¿Cómo cambio el idioma? | Comment changer la langue ?
Open My account and press your language. | Apra Il mio account e prema la Sua lingua. | Öffnen Sie Mein Konto und drücken Sie auf Ihre Sprache. | Abra Mi cuenta y pulse su idioma. | Ouvrez Mon compte et appuyez sur votre langue.
What do I owe? | Quanto devo? | Was schulde ich? | ¿Cuánto debo? | Combien dois-je ?
You asked me to approve something. What do I do? | Mi avete chiesto di approvare qualcosa. Cosa faccio? | Ich soll etwas genehmigen. Was tue ich? | Me pidieron que aprobara algo. ¿Qué hago? | Vous m’avez demandé d’approuver quelque chose. Que faire ?
How do I change my password? | Come cambio la password? | Wie ändere ich mein Passwort? | ¿Cómo cambio mi contraseña? | Comment changer mon mot de passe ?
How do I put this on my phone? | Come lo metto sul telefono? | Wie kommt das auf mein Telefon? | ¿Cómo lo pongo en mi teléfono? | Comment le mettre sur mon téléphone ?
Open My shipments and press the shipment. | Apra Le mie spedizioni e prema la spedizione. | Öffnen Sie Meine Sendungen und drücken Sie auf die Sendung. | Abra Mis envíos y pulse el envío. | Ouvrez Mes envois et appuyez sur l’envoi.
Open Costs. It lists every shipment, what you paid and what is left. | Apra Costi. Elenca ogni spedizione, quanto ha pagato e quanto resta. | Öffnen Sie Kosten. Dort steht jede Sendung, was bezahlt und was offen ist. | Abra Costes. Muestra cada envío, lo que pagó y lo que queda. | Ouvrez Coûts. Chaque envoi y figure, avec ce qui est payé et ce qui reste.
Open Documents. Press Open to read one, or the arrow to download it. | Apra Documenti. Prema Apri per leggerne uno, o la freccia per scaricarlo. | Öffnen Sie Dokumente. Drücken Sie auf Öffnen zum Lesen oder auf den Pfeil zum Herunterladen. | Abra Documentos. Pulse Abrir para leer uno, o la flecha para descargarlo. | Ouvrez Documents. Appuyez sur Ouvrir pour en lire un, ou sur la flèche pour le télécharger.
Open My account and type a new one. | Apra Il mio account e ne scriva una nuova. | Öffnen Sie Mein Konto und geben Sie ein neues ein. | Abra Mi cuenta y escriba una nueva. | Ouvrez Mon compte et saisissez-en un nouveau.
Android: open it in Chrome, press the three dots, then Add to home screen. | Android: lo apra in Chrome, prema i tre puntini, poi Aggiungi a schermata Home. | Android: in Chrome öffnen, auf die drei Punkte drücken, dann Zum Startbildschirm. | Android: ábralo en Chrome, pulse los tres puntos y Añadir a pantalla de inicio. | Android : ouvrez-le dans Chrome, appuyez sur les trois points, puis Ajouter à l’écran d’accueil.
iPhone: open this site in Safari, press Share, then Add to Home Screen. | iPhone: apra questo sito in Safari, prema Condividi, poi Aggiungi alla schermata Home. | iPhone: diese Seite in Safari öffnen, auf Teilen drücken, dann Zum Home-Bildschirm. | iPhone: abra este sitio en Safari, pulse Compartir y Añadir a pantalla de inicio. | iPhone : ouvrez ce site dans Safari, appuyez sur Partager, puis Sur l’écran d’accueil.
What the steps mean | Cosa significano i passaggi | Was die Schritte bedeuten | Qué significan los pasos | Ce que signifient les étapes
We said yes. The watches are not with us yet. | Abbiamo detto sì. Gli orologi non sono ancora da noi. | Wir haben zugesagt. Die Uhren sind noch nicht bei uns. | Dijimos que sí. Los relojes aún no están con nosotros. | Nous avons accepté. Les montres ne sont pas encore chez nous.
We have them and look at each one. | Li abbiamo e li guardiamo uno per uno. | Wir haben sie und sehen uns jede an. | Los tenemos y miramos cada uno. | Nous les avons et examinons chacune.
The client looks at the pictures and the price and says yes. | Lei guarda le foto e il prezzo e dice sì. | Sie sehen Bilder und Preis und sagen Ja. | Usted ve las fotos y el precio y dice que sí. | Vous regardez les photos et le prix et dites oui.
The box is being closed and the label printed. | Il pacco viene chiuso e l’etichetta stampata. | Das Paket wird verschlossen und das Etikett gedruckt. | Se cierra el paquete y se imprime la etiqueta. | Le colis est fermé et l’étiquette imprimée.
The courier has it. | Ce l’ha il corriere. | Der Kurier hat sie. | Lo tiene el mensajero. | Le transporteur l’a.
Someone signed for it. | Qualcuno ha firmato la ricezione. | Jemand hat den Empfang unterschrieben. | Alguien firmó la recepción. | Quelqu’un a signé la réception.
Check the watch | Controllo dell’orologio | Die Uhr prüfen | Revisar el reloj | Vérifier la montre
When it is delivered you see the total cost of the shipment. | Alla consegna vede il costo totale della spedizione. | Nach der Zustellung sehen Sie die Gesamtkosten. | Al entregarse verá el coste total del envío. | À la livraison, vous voyez le coût total de l’envoi.
None yet | Ancora niente | Noch nichts | Nada aún | Rien encore
None yet. | Ancora niente. | Noch nichts. | Nada aún. | Rien encore.
Not yet | Non ancora | Noch nicht | Aún no | Pas encore
You paid | Ha pagato | Sie haben bezahlt | Ha pagado | Vous avez payé
is waiting for your confirmation | attende la Sua conferma | wartet auf Ihre Bestätigung | espera su confirmación | attend votre confirmation
See what we received and accept or decline. | Veda cosa abbiamo ricevuto e accetti o rifiuti. | Sehen Sie, was wir erhalten haben, und nehmen Sie an oder lehnen Sie ab. | Vea lo que hemos recibido y acepte o rechace. | Voyez ce que nous avons reçu et acceptez ou refusez.
Live | In diretta | Live | En vivo | En direct
One more shipment | Un’altra spedizione | Eine weitere Sendung | Un envío más | Un envoi de plus
Document | Documento | Dokument | Documento | Document
* Go to | Vai a | Gehe zu | Ir a | Aller à
* Start | Inizia | Starten | Empezar | Commencer
* Look | Aspetto | Aussehen | Aspecto | Apparence
* Account | Account | Konto | Cuenta | Compte
* Quick jump | Vai subito a | Schnellzugriff | Ir rápido a | Accès rapide
* Go to a page, or type to search | Vada a una pagina o scriva per cercare | Seite öffnen oder zum Suchen tippen | Vaya a una página o escriba para buscar | Allez à une page ou tapez pour rechercher
* Search | Cerca | Suchen | Buscar | Rechercher
* Nothing matches. | Nessun risultato. | Nichts gefunden. | Sin resultados. | Aucun résultat.
* Dismiss | Chiudi | Schließen | Cerrar | Fermer
* Click to copy | Clicchi per copiare | Zum Kopieren klicken | Clic para copiar | Cliquer pour copier
* Copied | Copiato | Kopiert | Copiado | Copié
* Close | Chiudi | Schließen | Cerrar | Fermer
* File viewer | Visualizzatore | Dateiansicht | Visor de archivos | Visionneuse
* Open in a new tab | Apri in una nuova scheda | In neuem Tab öffnen | Abrir en otra pestaña | Ouvrir dans un nouvel onglet
* ↑ ↓ to move | ↑ ↓ per spostarsi | ↑ ↓ zum Bewegen | ↑ ↓ para moverse | ↑ ↓ pour naviguer
* Enter to open | Invio per aprire | Enter zum Öffnen | Intro para abrir | Entrée pour ouvrir
* Esc to close | Esc per chiudere | Esc zum Schließen | Esc para cerrar | Échap pour fermer
* Search for “{0}” | Cerca “{0}” | Nach „{0}“ suchen | Buscar «{0}» | Rechercher « {0} »
* Previous | Precedente | Zurück | Anterior | Précédent
* Next | Successivo | Weiter | Siguiente | Suivant
* Show | Mostra | Zeigen | Mostrar | Afficher
* Hide | Nascondi | Verbergen | Ocultar | Masquer
* Show password | Mostra password | Passwort zeigen | Mostrar contraseña | Afficher le mot de passe
* Hide password | Nascondi password | Passwort verbergen | Ocultar contraseña | Masquer le mot de passe
* Keep it | Lascia così | Behalten | Dejarlo | Garder
* Yes, remove | Sì, rimuovi | Ja, entfernen | Sí, quitar | Oui, retirer
* Take the picture | Scatti la foto | Bild aufnehmen | Haga la foto | Prenez la photo
* Take a picture or choose a file | Scatti una foto o scelga un file | Bild aufnehmen oder Datei wählen | Haga una foto o elija un archivo | Prenez une photo ou choisissez un fichier
* Take or choose pictures | Scatti o scelga le foto | Bilder aufnehmen oder wählen | Haga o elija fotos | Prenez ou choisissez des photos
* Drop files here, or press to choose | Trascini qui i file o prema per scegliere | Dateien hierher ziehen oder zum Wählen drücken | Suelte aquí los archivos o pulse para elegir | Déposez les fichiers ici ou appuyez pour choisir
* Drop pictures here, or press to choose | Trascini qui le foto o prema per scegliere | Bilder hierher ziehen oder zum Wählen drücken | Suelte aquí las fotos o pulse para elegir | Déposez les photos ici ou appuyez pour choisir
* PDF or picture | PDF o foto | PDF oder Bild | PDF o foto | PDF ou photo
* JPG, PNG or WebP | JPG, PNG o WebP | JPG, PNG oder WebP | JPG, PNG o WebP | JPG, PNG ou WebP
* , several at once | , anche più insieme | , mehrere zugleich | , varios a la vez | , plusieurs à la fois
* , up to 15 MB each | , fino a 15 MB ciascuno | , je bis 15 MB | , hasta 15 MB cada uno | , 15 Mo maximum chacun
* Use a JPG, PNG or WebP picture | Usi una foto JPG, PNG o WebP | Bitte ein Bild in JPG, PNG oder WebP | Use una foto JPG, PNG o WebP | Utilisez une photo JPG, PNG ou WebP
* Use a PDF or a picture | Usi un PDF o una foto | Bitte ein PDF oder ein Bild | Use un PDF o una foto | Utilisez un PDF ou une photo
* That file is too large, 15 MB at most | Il file è troppo grande, massimo 15 MB | Die Datei ist zu groß, höchstens 15 MB | El archivo es demasiado grande, máximo 15 MB | Fichier trop volumineux, 15 Mo au maximum
* too large, 15 MB at most | troppo grande, massimo 15 MB | zu groß, höchstens 15 MB | demasiado grande, máximo 15 MB | trop volumineux, 15 Mo au maximum
`;
module.exports = TEXT.trim().split('\n').map((line) => {
  const js = line.startsWith('* '), row = (js ? line.slice(2) : line).split(' | ').map((x) => x.trim());
  if (row.length !== 5) throw new Error('lang.js: this line needs five parts: ' + line.slice(0, 80));
  return Object.assign(row, { js });
});
