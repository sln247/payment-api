const express = require('express');
const app = express();
app.use(express.json());

// আপনার গোপন API Key (অ্যাপেও ঠিক এটাই বসাবেন)
const API_SECRET = process.env.API_SECRET || "MY_SECRET_1234";

// অস্থায়ী মেমোরি ডাটাবেস (পরে এখানে Firebase বা MongoDB যুক্ত করতে পারবেন)
let transactions = [];

// ১. সার্ভার স্ট্যাটাস চেক (UptimeRobot ও ব্রাউজারের জন্য)
app.get('/', (req, res) => {
    res.status(200).send('Payment API is Live and Running!');
});

// ২. ফোন থেকে আসা bKash/Nagad/Rocket SMS রিসিভ করা
app.post('/receive-sms', (req, res) => {
    const authHeader = req.headers['authorization'];
    if (authHeader !== `Bearer ${API_SECRET}`) {
        return res.status(403).json({ success: false, message: 'Unauthorized' });
    }

    const { sender, message } = req.body;
    if (!sender || !message) {
        return res.status(400).json({ success: false, message: 'Missing sender or message' });
    }

    let provider = null;
    let amount = null;
    let trxId = null;

    if (sender.toLowerCase().includes('bkash') && message.includes('received Tk')) {
        provider = 'bKash';
        const amt = message.match(/received Tk ([\d,.]+)/);
        const trx = message.match(/TrxID ([A-Z0-9]+)/);
        amount = amt ? parseFloat(amt[1].replace(/,/g, '')) : null;
        trxId = trx ? trx[1] : null;
    } else if (sender.toLowerCase().includes('nagad') && message.includes('Money Received')) {
        provider = 'Nagad';
        const amt = message.match(/Amount: Tk ([\d,.]+)/);
        const trx = message.match(/TxnID: ([A-Z0-9]+)/);
        amount = amt ? parseFloat(amt[1].replace(/,/g, '')) : null;
        trxId = trx ? trx[1] : null;
    } else if ((sender.includes('16216') || sender.toLowerCase().includes('rocket')) && message.includes('received')) {
        provider = 'Rocket';
        const amt = message.match(/Tk([\d,.]+)/);
        const trx = message.match(/TxnId:([A-Z0-9]+)/i);
        amount = amt ? parseFloat(amt[1].replace(/,/g, '')) : null;
        trxId = trx ? trx[1] : null;
    }

    if (provider && amount && trxId) {
        const exists = transactions.find(t => t.trxId === trxId);
        if (!exists) {
            transactions.push({ provider, amount, trxId, status: 'unused', time: new Date() });
        }
        return res.status(200).json({ success: true, provider, amount, trxId });
    }

    return res.status(200).json({ success: false, message: 'Not a payment SMS' });
});

// ৩. মূল অ্যাপ থেকে পেমেন্ট ভেরিফাই করা
app.post('/verify-payment', (req, res) => {
    const { trxId, expectedAmount } = req.body;
    const found = transactions.find(t => t.trxId === trxId && t.status === 'unused');

    if (found && found.amount >= Number(expectedAmount)) {
        found.status = 'used';
        return res.status(200).json({ verified: true, provider: found.provider, amount: found.amount });
    }
    return res.status(400).json({ verified: false, message: 'Invalid or already used TrxID' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
