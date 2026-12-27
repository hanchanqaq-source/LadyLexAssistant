import json
from pathlib import Path
import random
import unittest
from scripts.build_mobile import make_native, materialize
from lady.plan import RULES,compile_plan


class MobileJobs(unittest.TestCase):
    def test_native_parameters_match_whitelist_compiler(self):
        rng=random.Random(42)
        data=make_native()
        for k,fields in RULES.items():
            for i in range(60 if fields else 1):
                item={'kind':k,**{n:rng.choice(v) for n,v in fields.items()}}
                [ref]=compile_plan({'items':[item],'exitGame':False})
                job=materialize(data,item)
                self.assertEqual(job['entry'],ref.entry)
                self.assertEqual(job['pipeline'],ref.pipeline,(k,item))
        self.assertEqual(data['finish']['entry'],'收尾工作')
        with self.assertRaises(ValueError):materialize(data,{'kind':'map','code':'11-9'})
        with self.assertRaises(ValueError):materialize(data,{'kind':'shell'})
        with self.assertRaises(ValueError):materialize(data,{'kind':'claim','force':True})
