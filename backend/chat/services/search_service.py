"""
Web search service using DuckDuckGo (100% free, no API key needed).
"""
from duckduckgo_search import DDGS
from typing import Optional
import logging

logger = logging.getLogger(__name__)


class SearchService:
    """Service for web search using DuckDuckGo (free)"""
    
    def __init__(self):
        self.ddgs = DDGS()
    
    def search(
        self,
        query: str,
        max_results: int = 5,
        region: str = "wt-wt"
    ) -> list[dict]:
        """
        Search the web using DuckDuckGo.
        
        Args:
            query: Search query string
            max_results: Maximum number of results to return
            region: Region code (wt-wt for worldwide)
            
        Returns:
            List of search results with title, link, and snippet
        """
        try:
            results = []
            for r in self.ddgs.text(query, max_results=max_results, region=region):
                results.append({
                    'title': r.get('title', ''),
                    'link': r.get('href', ''),
                    'snippet': r.get('body', '')
                })
            return results
        except Exception as e:
            logger.error(f"Search error: {e}")
            return []
    
    def search_code(
        self,
        query: str,
        max_results: int = 5
    ) -> list[dict]:
        """
        Search for code-related content (adds 'programming' to query).
        """
        code_query = f"{query} programming code example"
        return self.search(code_query, max_results)
    
    def format_results_for_llm(self, results: list[dict]) -> str:
        """
        Format search results as context for the LLM.
        """
        if not results:
            return ""
        
        formatted = "Here are some relevant web search results:\n\n"
        for i, r in enumerate(results, 1):
            formatted += f"{i}. **{r['title']}**\n"
            formatted += f"   {r['snippet']}\n"
            formatted += f"   Source: {r['link']}\n\n"
        
        return formatted
