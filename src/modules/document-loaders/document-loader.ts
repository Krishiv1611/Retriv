import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { CheerioWebBaseLoader } from "@langchain/community/document_loaders/web/cheerio";
import { Document } from "@langchain/core/documents";
import { TextLoader } from "@langchain/classic/document_loaders/fs/text";
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import path from "path";

export async function splitDocToChunks(docs:Document<Record<string,any>>[],props:{chunkSize:number,chunkOverlap:number}){
    const splitter=new RecursiveCharacterTextSplitter({...props});
    const splitDocs=await splitter.splitDocuments(docs);
    return splitDocs;
}

export async function loadweb(url:string){
    const loader=new CheerioWebBaseLoader(url);
    const docs=await loader.load();
    return docs;
}

export async function loadPDF(filePath:string){
    const loader=new PDFLoader(filePath);
    const docs=await loader.load();
    return docs;
}

export async function loadText(filePath:string){
    const loader=new TextLoader(filePath);
    const docs=loader.load();
    return docs;
}
export async function loadDocument(
  filePath: string,
  chunkSize: number = 1000,
  chunkOverlap: number = 200
) {
  const ext = path.extname(filePath).toLowerCase();
  let docs: Document[] = [];

  switch (ext) {
    case ".pdf": 
      docs = await loadPDF(filePath);
      break;
    case ".txt":
    case ".md":
      docs = await loadText(filePath);
      break;
    default:
      throw new Error(`Unsupported file: ${ext}`);
  }

  return await splitDocToChunks(docs, { chunkSize, chunkOverlap });
}

