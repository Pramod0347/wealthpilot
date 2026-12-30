"""The Research page reads backend fields by name. This fails if the two drift apart."""

from __future__ import annotations

import re
import types
import typing
import unittest
from pathlib import Path

from app.schemas import research

API_TS = Path(__file__).resolve().parents[2] / "frontend" / "src" / "lib" / "api.ts"

# TypeScript type -> backend model
CONTRACT = {
    "CompanyOverview": research.CompanyOverview,
    "CompanyFundamentals": research.CompanyFundamentals,
    "FinancialStatementRow": research.FinancialStatementRow,
    "PeerComparisonItem": research.PeerComparisonItem,
    "CompanyTechnicals": research.CompanyTechnicals,
    "ValuationScenario": research.ValuationScenario,
    "CompanyValuationScenarios": research.CompanyValuationScenarios,
    "RiskIndicator": research.RiskIndicator,
    "CompanyRisk": research.CompanyRisk,
    "AIResearchContent": research.AIResearchContent,
    "AIResearchPoint": research.AIResearchPoint,
    "AIAnalystCall": research.AIAnalystCall,
    "AIResearchSource": research.AIResearchSource,
    "AnalystConsensus": research.AnalystConsensus,
    "AIResearchReport": research.AIResearchReportRead,
    "MarketIndexItem": research.MarketIndexItem,
    "MarketMoverItem": research.MarketMoverItem,
}


def _typescript_fields(source: str, name: str) -> dict[str, str]:
    match = re.search(rf"export type {name} = \{{\n(.*?)\n\}}", source, re.DOTALL)
    assert match, f"{name} not found in api.ts"
    return dict(re.findall(r"^  (\w+)\??: (.+)$", match.group(1), re.MULTILINE))


def _python_kind(annotation: object) -> str:
    options = [annotation]
    if typing.get_origin(annotation) in (typing.Union, types.UnionType):
        options = [arg for arg in typing.get_args(annotation) if arg is not type(None)]
    first = options[0]
    if first in (int, float):
        return "number"
    if first is bool:
        return "boolean"
    if first is str:
        return "string"
    return "other"


def _typescript_kind(text: str) -> str:
    base = text.replace("| null", "").strip()
    return base if base in ("number", "string", "boolean") else "other"


class FrontendContractTests(unittest.TestCase):
    def test_research_types_match_the_backend(self) -> None:
        source = API_TS.read_text()
        problems = []
        for name, model in CONTRACT.items():
            for field, ts_type in _typescript_fields(source, name).items():
                if field not in model.model_fields:
                    problems.append(f"{name}.{field} is not sent by the backend")
                    continue
                expected, actual = _python_kind(model.model_fields[field].annotation), _typescript_kind(ts_type)
                if "other" in (expected, actual):
                    # Text unions ('STOCK' | 'ETF') and nested types; a plain number or flag must not hide here.
                    if {expected, actual} & {"number", "boolean"}:
                        problems.append(f"{name}.{field}: page expects {ts_type}, backend sends {expected}")
                elif expected != actual:
                    problems.append(f"{name}.{field}: page expects {actual}, backend sends {expected}")
        self.assertEqual(problems, [])


if __name__ == "__main__":
    unittest.main()
