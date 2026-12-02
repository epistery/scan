// The displayed name is the registrar's binding, not the contract's own claim;
// a manifest's declared identity pointers are carried as declared, not verified.
//
//   cd scan && npm test
import { pickName, registeredName } from '../lib/NameRegistry.mjs';
import { declaredIdentityLinks } from '../ingestion/DomainDiscovery.mjs';

let failures = 0; const check = (c, m) => c ? console.log('  ok  : ' + m) : (console.log('  FAIL: ' + m), failures++);
const REG = '0x44d91526953D94475be9100969BEC6afb0C14bb7';
const OLD = '0x80f84221dccc8d049f34b449dfc825b6940bd85f', NEW = '0x54007a45bf0a2fe49b4989d322c5109b7cc2acce';
const held = { [NEW]: 'rootz' };
const fakeTxt = async () => [[REG]];
const fakeContract = () => ({ nameOf: async (a) => held[a.toLowerCase()] || '' });

const oldR = await registeredName({ namespace: 'epistery.com', address: OLD, getContract: fakeContract, resolveTxt: fakeTxt });
const old = pickName({ registry: oldR, declared: 'rootz', directory: 'rootz' });
check(oldR.answered && old.name === null && old.nameSource === 'registrar', 'a contract that lost its name shows none, though it still claims "rootz"');

const newR = await registeredName({ namespace: 'epistery.com', address: NEW, getContract: fakeContract, resolveTxt: fakeTxt });
check(pickName({ registry: newR, declared: 'rootz' }).name === 'rootz', 'the holder the registrar names shows the name');

const noTxt = await registeredName({ namespace: 'nowhere.example', address: OLD, getContract: fakeContract, resolveTxt: async () => { throw new Error('ENOTFOUND'); } });
const fb = pickName({ registry: noTxt, declared: 'alice' });
check(!noTxt.answered && fb.name === 'alice' && fb.nameSource === 'declared', 'no registrar → the contract\'s own claim, labelled declared');

const rpcDown = await registeredName({ namespace: 'epistery.com', address: OLD, getContract: () => ({ nameOf: async () => { throw new Error('timeout'); } }), resolveTxt: fakeTxt });
check(!rpcDown.answered && /nameOf/.test(rpcDown.reason), 'a failed registrar read is "not answered", never "no name"');

const links = declaredIdentityLinks({ organization: { identity: {
  corpid: 'https://corpid.rootz.global/api/v1/resolve?identifier=0xD36A', delawareTradeName: ['636000', '636001'], junk: 5 } } });
check(links.length === 3 && links.every(l => l.declared === true), 'declared identity pointers are carried and marked declared');
check(links[0].relation === 'corpid' && links[0].url.startsWith('https://') && links[1].value === '636000', 'urls stay urls, ids stay values');
check(declaredIdentityLinks({}).length === 0 && declaredIdentityLinks({ organization: { identity: ['x'] } }).length === 0, 'no identity block → nothing');

if (failures) { console.log(`\n${failures} name/link check(s) failed`); process.exit(1); }
console.log('\nall name/link checks pass');
