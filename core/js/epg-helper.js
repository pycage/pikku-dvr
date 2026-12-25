"use strict";

const fs = require("fs");

const [command, ...args] = process.argv.slice(2);

function readJson(path)
{
    return JSON.parse(fs.readFileSync(path, "utf8"));
}

function readChannels()
{
    const channels = new Map();

    fs.readFileSync(args[0], "utf8").split(/\r?\n/).forEach(line =>
    {
        if (!line) return;
        const parts = line.split(":");
        const name = parts[0];
        const serviceId = parts[parts.length - 1];
        if (name.trim() && serviceId) channels.set(serviceId, name);
    });

    return [...channels.entries()].sort((a, b) =>
        a[1].localeCompare(b[1], undefined, { sensitivity: "base" }));
}

function readRecordings()
{
    return fs.readFileSync(args[1], "utf8").split(/\r?\n/).map(line =>
    {
        const parts = line.split("|");
        if (parts.length < 4) return null;
        return {
            start: Number(parts[0]),
            duration: Number(parts[1]),
            channel: parts[2],
            name: parts.slice(3).join("|").replace(/\0/g, " ")
        };
    }).filter(Boolean);
}

function readEvents()
{
    const epg = readJson(args[0]);
    const serviceId = args[2];
    const channelName = args[3];
    const now = Date.now() / 1000;
    const recordings = readRecordings();

    const events = Object.values((epg.services || {})[serviceId] || {})
        .filter(event =>
            Number(event.start) + Number(event.duration) > now &&
            Number(event.start) < now + 14 * 24 * 60 * 60
        )
        .map(event =>
        {
            const short = event.short || {};
            const name = short.name || "<no information>";
            const text = short.text || "";
            const recordingName = text ? name + " (" + text + ")" : name;
            return { ...event, name, text, recordingName };
        })
        .sort((a, b) => a.start - b.start);

    const uniqueEvents = [];
    const latestStartByDescription = new Map();
    events.forEach(event =>
    {
        const key = JSON.stringify([event.name, event.text]);
        const previousStart = latestStartByDescription.get(key);
        if (previousStart !== undefined && Number(event.start) - previousStart <= 5 * 60)
        {
            return;
        }
        latestStartByDescription.set(key, Number(event.start));
        uniqueEvents.push(event);
    });

    const scheduled = new Set();
    recordings.filter(recording => recording.channel === channelName).forEach(recording =>
    {
        const middle = recording.start + recording.duration / 2;
        const event = uniqueEvents.find(item =>
            item.start <= middle && item.start + item.duration >= middle
        );
        if (event) scheduled.add(event.eventId);
    });

    return uniqueEvents.map(event =>
    {
        const start = Number(event.start);
        const end = start + Number(event.duration);
        const conflict = recordings.some(recording =>
            recording.start < end && recording.start + recording.duration > start
        );
        return {
            ...event,
            recorded: scheduled.has(event.eventId),
            conflict
        };
    });
}

function formatTime(timestamp, format)
{
    return new Date(Number(timestamp) * 1000)
        .toLocaleString("sv-SE", format);
}

function eventTag(event)
{
    const duration = Math.round(Number(event.duration) / 60);
    const durationText = duration > 999 ? "..." : String(duration).padStart(3, " ");
    return formatTime(event.start, { dateStyle: "short", timeStyle: "short" })
        .replace(",", "") + " (" + durationText + " min)";
}

function findEvent(tag)
{
    const timeTag = tag.replace(/ [|-]$/, "");
    return readEvents().find(event => eventTag(event) === timeTag);
}

switch (command)
{
case "validate":
    readJson(args[0]);
    break;

case "channels":
    readChannels().forEach(([serviceId, name]) =>
        console.log(serviceId + "\t" + name));
    break;

case "events":
{
    let previousDay = "";
    readEvents().forEach(event =>
    {
        const day = formatTime(event.start, { dateStyle: "short" }).replace(",", "");
        const separator = event.conflict ? " |" : previousDay && day !== previousDay ? " -" : "";
        previousDay = day;
        const shortDescription = event.text.replace(/\0/g, " ").trim();
        const description = shortDescription ? " (" + shortDescription + ")" : "";
        const label = (event.recorded ? "[REC] " : "") + event.name + description;
        console.log(eventTag(event) + separator + "\t" + label);
    });
    break;
}

case "title":
{
    const event = findEvent(args[4]);
    if (!event) throw new Error("Selected EPG item was not found.");
    console.log(event.name);
    break;
}

case "conflict":
{
    const event = findEvent(args[4]);
    if (!event) throw new Error("Selected EPG item was not found.");
    const start = Number(event.start);
    const end = start + Number(event.duration);
    const recording = readRecordings().find(item =>
        item.channel !== args[3] &&
        item.start < end &&
        item.start + item.duration > start
    );
    if (recording)
    {
        console.log("Channel: " + recording.channel);
        console.log("Show: " + recording.name);
    }
    break;
}

case "details":
{
    const event = findEvent(args[4]);
    if (!event) throw new Error("Selected EPG item was not found.");
    const end = Number(event.start) + Number(event.duration);
    const duration = Number(event.duration);
    const description = (event.text || "").replace(/\0/g, "\n");
    const extended = (event.extended && event.extended.text || "").replace(/\0/g, "\n");
    console.log("");
    console.log("Channel: " + args[3]);
    console.log("When: " +
        formatTime(event.start, { dateStyle: "short", timeStyle: "short" }) + " - " +
        formatTime(end, { hour: "2-digit", minute: "2-digit" }));
    console.log("Duration: " + Math.floor(duration / 60) + " minutes");
    console.log("Recording: " + (event.recorded ? "Yes" : "No"));
    console.log("");
    console.log(description);
    if (extended) console.log("\n" + extended);
    break;
}

case "action":
{
    const event = findEvent(args[4]);
    if (!event) throw new Error("Selected EPG item was not found.");
    console.log([
        event.start,
        event.duration,
        event.recordingName,
        event.recorded ? "recorded" : "not-recorded"
    ].join("\t"));
    break;
}

default:
    throw new Error("Usage: epg-helper.js validate|channels|events|title|conflict|details|action ...");
}
