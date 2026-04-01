let express = require('express');
let router = express.Router();
let mongoose = require('mongoose');

let messageModel = require('../schemas/messages');
let userModel = require('../schemas/users');
let { CheckLogin } = require('../utils/authHandler');
let messageUpload = require('../utils/messageUploadHandler');

router.get('/', CheckLogin, async function (req, res, next) {
    try {
        let currentUserId = req.user._id.toString();
        let messages = await messageModel.find({
            $or: [
                { from: req.user._id },
                { to: req.user._id }
            ]
        }).sort({ createdAt: -1 })
            .populate('from', 'username fullName avatarUrl')
            .populate('to', 'username fullName avatarUrl');

        let latestMessageByUser = new Map();
        for (const message of messages) {
            let partnerId = message.from._id.toString() === currentUserId
                ? message.to._id.toString()
                : message.from._id.toString();

            if (!latestMessageByUser.has(partnerId)) {
                latestMessageByUser.set(partnerId, message);
            }
        }

        res.send(Array.from(latestMessageByUser.values()));
    } catch (error) {
        res.status(400).send({ message: error.message });
    }
});

router.get('/:userID', CheckLogin, async function (req, res, next) {
    try {
        let userID = req.params.userID;
        if (!mongoose.Types.ObjectId.isValid(userID)) {
            res.status(400).send({ message: 'userID khong hop le' });
            return;
        }

        let targetUser = await userModel.findOne({
            _id: userID,
            isDeleted: false
        });

        if (!targetUser) {
            res.status(404).send({ message: 'nguoi nhan khong ton tai' });
            return;
        }

        let messages = await messageModel.find({
            $or: [
                { from: req.user._id, to: userID },
                { from: userID, to: req.user._id }
            ]
        }).sort({ createdAt: 1 })
            .populate('from', 'username fullName avatarUrl')
            .populate('to', 'username fullName avatarUrl');

        res.send(messages);
    } catch (error) {
        res.status(400).send({ message: error.message });
    }
});

router.post('/', CheckLogin, messageUpload.single('file'), async function (req, res, next) {
    try {
        let to = req.body.to;

        if (!to || !mongoose.Types.ObjectId.isValid(to)) {
            res.status(400).send({ message: 'to phai la userID hop le' });
            return;
        }

        let targetUser = await userModel.findOne({
            _id: to,
            isDeleted: false
        });

        if (!targetUser) {
            res.status(404).send({ message: 'nguoi nhan khong ton tai' });
            return;
        }

        let messageContent;
        if (req.file) {
            messageContent = {
                type: 'file',
                text: req.file.path.replace(/\\/g, '/')
            };
        } else {
            let text = req.body.text ? String(req.body.text).trim() : '';
            if (!text) {
                res.status(400).send({ message: 'text khong duoc de trong neu khong co file' });
                return;
            }
            messageContent = {
                type: 'text',
                text: text
            };
        }

        let newMessage = new messageModel({
            from: req.user._id,
            to: to,
            messageContent: messageContent
        });

        await newMessage.save();
        await newMessage.populate('from', 'username fullName avatarUrl');
        await newMessage.populate('to', 'username fullName avatarUrl');

        res.send(newMessage);
    } catch (error) {
        res.status(400).send({ message: error.message });
    }
});

module.exports = router;
