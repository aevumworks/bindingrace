// Node 24. Supply exact unmodified files from the paths below in <dir>/<sha>/.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {stripTypeScriptTypes} from 'node:module';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const versions = {
  base: ['9d48448a2a4ccfc5f6c70f769ed28fbc7a6e3991','f959ea378a4609182ad37a237f1c5ac62d99d93a0bdc1d401ceaba820b4b445f','4cc7fb050477a32d1867cadd9f0c6fb55b0bfd9679848fddb3aa53ae7f685c29'],
  '1532':['5cf748b52059a8e9318395e9d9ce65b2c12d8e51','16cd91924b6ee218269e1885c2f65b756c0489763db72d471b7ad1ffdd500b43','681129741793bdc7cb75e08fea5ef8937c53da96006eec6f8a7f7ff0642b2294'],
  '1547':['1e6f40cd283a6c601483ab9d68fd0725bac7a38a','752ded43d2abfeac846b609501b49dd3ab583fb505c8c24f4d45d29d47ff69d1','6237da756e91cecb1213b91f1556134ad6fdf92039f18e4c5b37687789a20865']
};
const names=['message-composer-references.ts','use-composer-document-paste.ts'];
const baseDir='apps/web/src/features/rooms/chat';
function replay(label, sha, hashes, input) {
  const code = input.map((src,i)=>{
    assert.equal(createHash('sha256').update(src).digest('hex'),hashes[i]);
    return stripTypeScriptTypes(src.replace(/^import [^;]+;\s*/gm,'').replace(/^export /gm,''));
  }).join('\n');
  // Test the synchronous, already-in-catalog paste branch only. Stub the link
  // decoder and React hook wiring; preserve the exact paste and token logic.
  const env = {
    filesFromClipboard:()=>[], parseInternalRoomDocumentLink:documentId=>({documentId}),
    window:{location:{origin:'https://test.invalid'}},useRef:current=>({current}),
    useLayoutEffect:f=>f()
  };
  const hook = Function(...Object.keys(env),code+'\nreturn useComposerDocumentPaste;')(...Object.values(env));
  const A={documentId:'doc-a',name:'Notes',updatedAt:''};
  const B={...A,documentId:'doc-b'};
  for (const [kind,first,second] of [['growth',[B],[B,A]], ['permutation',[A,B],[B,A]]]) {
    const refs={current:[]};
    let body='';
    for(const [documentOptions,doc] of [[first,B],[second,A]]) {
      const draft={body,selectedDocumentsRef:refs,documentOptions,pendingCaretRef:{},
        updateBody:next=>{body=next}};
      hook({draft,documentOptionsReady:true,attachments:{},picker:{closePicker(){}}})
        .handlePaste({clipboardData:{getData:()=>doc.documentId},currentTarget:{},preventDefault(){}});
    }
    const ids=body.trim().split(/\s+/).map(t=>refs.current.find(r=>r.token===t)?.documentId);
    const observed={label,sha,kind,body:body.trim(),references:refs.current,ids};
    console.log(JSON.stringify(observed));
    assert.deepEqual(ids,label==='base'&&kind==='growth'?['doc-a','doc-a']:['doc-b','doc-a']);
  }
}
for (const label of ['base','1532','1547']) {
  const [sha,...hashes]=versions[label];
  const input=names.map(f=>readFileSync(join(process.argv[2],sha,baseDir,f),'utf8'));
  replay(label,sha,hashes,input);
}
