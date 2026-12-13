"""Build the knowledge base behind "Ask about Jay".

Facts (ask.js, written from my CV and dissertation) -> BGE-small embeddings -> a ChromaDB collection (rag/chroma)
-> a retrieval check run through Chroma -> rag/index.js, the export the live site searches (a JS module, so any bundler takes it).

The site runs on Cloudflare, where ChromaDB can't run, so the function in functions/api/ask.js does the same
cosine search over this export. It embeds questions with the same model (Workers AI @cf/baai/bge-small-en-v1.5,
CLS pooling), so its vectors live in the same space as the ones stored here.

Run from the site folder:  python rag/build.py     (needs chromadb and fastembed, plus node for reading ask.js)
"""
import json
import os
import pathlib
import subprocess

os.environ['ANONYMIZED_TELEMETRY'] = 'False'     # no usage pings from Chroma
import chromadb  # noqa: E402
from chromadb.config import Settings  # noqa: E402
from fastembed import TextEmbedding  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
MODEL = 'BAAI/bge-small-en-v1.5'

# The same questions ask.js checks its keyword search with, so both retrievers are held to one standard.
CHECK = {
    'what did you build at TCS?': 'tcs', 'where are you from': 'origin', 'what did you study?': 'education',
    'tell me about your dissertation': 'research', 'how much did hallucination drop': 'results', 'do you know AWS': 'cloud',
    'how can I email you': 'contact', 'which languages do you speak': 'languages', 'what is the LLM ensemble': 'ensemble',
    'who is your supervisor': 'ra', 'are you looking for a job': 'hire', 'what was your first job': 'java',
    'what tech stack do you use': 'skills', 'POS project': 'pos', 'how does planningrag work': 'how',
}


def main():
    read = "import { FACTS } from './ask.js'; console.log(JSON.stringify(FACTS))"
    facts = json.loads(subprocess.run(['node', '--input-type=module', '-e', read], cwd=ROOT, capture_output=True, text=True, check=True).stdout)

    embedder = TextEmbedding(MODEL)
    docs = [f"{f['label']} {f['a']}" for f in facts]
    vectors = [v.tolist() for v in embedder.embed(docs)]

    client = chromadb.PersistentClient(path=str(ROOT / 'rag' / 'chroma'), settings=Settings(anonymized_telemetry=False))
    if 'jay' in [c.name for c in client.list_collections()]:
        client.delete_collection('jay')
    col = client.create_collection('jay', metadata={'hnsw:space': 'cosine', 'embedding_model': MODEL})
    col.add(ids=[f['id'] for f in facts], documents=docs, embeddings=vectors,
            metadatas=[{'label': f['label'], 'src': f.get('src', ''), 'go': f.get('go', '')} for f in facts])

    found = col.query(query_embeddings=[v.tolist() for v in embedder.embed(list(CHECK))], n_results=3)['ids']
    misses = [(q, want, ids) for (q, want), ids in zip(CHECK.items(), found) if want not in ids]
    print(f'{col.count()} facts in ChromaDB; dense retrieval hit@3 {len(CHECK) - len(misses)}/{len(CHECK)} (the live search also fuses keyword ranks)')
    for q, want, ids in misses:
        print(f'  miss: {q!r} wanted {want}, got {ids}')

    got = col.get(include=['embeddings', 'documents', 'metadatas'])
    index = {
        'model': MODEL, 'dim': len(vectors[0]), 'store': f'chromadb {chromadb.__version__}, collection "jay", cosine',
        'chunks': [{'id': i, 'text': d, 'label': m['label'], 'src': m['src'], 'go': m['go'], 'v': [round(float(x), 5) for x in e]}
                   for i, d, m, e in zip(got['ids'], got['documents'], got['metadatas'], got['embeddings'])],
    }
    (ROOT / 'rag' / 'index.js').write_text('export default ' + json.dumps(index, separators=(',', ':')) + ';\n')
    print(f"wrote rag/index.js ({len(index['chunks'])} chunks)")


if __name__ == '__main__':
    main()
