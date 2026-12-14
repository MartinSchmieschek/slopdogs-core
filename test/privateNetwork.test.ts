/**
 * Die gemeinsame Netzsperre (Worker-`fetch` und `keys.fetch` im Server): private, lokale und Sonder-Adressen sind
 * gesperrt, oeffentliche nicht — auch wenn eine IPv4 in einer IPv6 steckt (::ffff, NAT64, 6to4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPrivateNetworkAddress } from '@martinschmieschek/slopdogs-core/runtime';

test('Netzsperre: bisherige Bereiche bleiben gesperrt', () => {
    for (const a of [
        '127.0.0.1',
        '10.1.2.3',
        '172.16.0.1',
        '192.168.1.1',
        '169.254.169.254',
        '0.0.0.0',
        '::1',
        '::',
        'fc00::1',
        'fe80::1',
        '::ffff:10.0.0.1',
    ]) {
        assert.equal(isPrivateNetworkAddress(a), true, a);
    }
});

test('Netzsperre 0.3.6: CGNAT, Benchmark, Multicast, 240/4, Broadcast, IPv6-Multicast', () => {
    for (const a of [
        '100.64.0.1',
        '100.100.100.200',
        '100.127.255.255',
        '198.18.0.1',
        '198.19.255.254',
        '224.0.0.1',
        '239.255.255.250',
        '240.0.0.1',
        '255.255.255.255',
        'ff02::1',
    ]) {
        assert.equal(isPrivateNetworkAddress(a), true, a);
    }
    for (const a of ['100.63.255.255', '100.128.0.1', '198.17.0.1', '198.20.0.1', '223.255.255.255']) {
        assert.equal(isPrivateNetworkAddress(a), false, a);
    }
});

test('Netzsperre 0.3.6: NAT64 und 6to4 entscheiden nach der eingebetteten IPv4', () => {
    for (const a of [
        '64:ff9b::a00:1',
        '64:ff9b::10.0.0.1',
        '64:ff9b::7f00:1',
        '64:ff9b::a9fe:a9fe',
        '2002:a00:1::1',
        '2002:7f00:1::',
        '[2002:c0a8:101::1]',
        '2002:6440:1::',
    ]) {
        assert.equal(isPrivateNetworkAddress(a), true, a);
    }
    for (const a of ['64:ff9b::5db8:d822', '64:ff9b::93.184.216.34', '2002:5db8:d822::1']) {
        assert.equal(isPrivateNetworkAddress(a), false, a);
    }
});

test('Netzsperre: oeffentliche Adressen bleiben offen', () => {
    for (const a of ['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111', '2a00:1450:4001:80b::200e']) {
        assert.equal(isPrivateNetworkAddress(a), false, a);
    }
});
