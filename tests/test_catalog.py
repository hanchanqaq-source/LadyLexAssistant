import json
from pathlib import Path
import unittest


class Catalog(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        body=Path('web/catalog.js').read_text('utf8')
        cls.cat=json.loads(body.split('window.CATALOG=')[1].strip().rstrip(';'))

    def test_shop_categories_and_limits(self):
        rows=self.cat['shop']
        self.assertTrue(all(r[1] and type(r[3]) is int for r in rows))
        self.assertIn(['战利品','装备','军旗攻击机（AS.30）',135,3],rows)
        self.assertIn(['战利品','装备','F-4B',130,1],rows)

    def test_boss_counts_and_enemy_thresholds(self):
        m=next(m for m in self.cat['maps'] if m['code']=='3-4')
        self.assertEqual(m['enemies']['JBOSS']['战列'],[1,2])
        self.assertEqual(m['limits']['A'],[68,0,0,37.7])
        self.assertIn('轻巡',m['suppress'])
        self.assertTrue(all(len(x['limits'])==len(x['enemies']) for x in self.cat['maps']))

    def test_expedition_and_eq_data(self):
        self.assertIn(['1-3','近海巡逻',30,'2驱逐',3,30,30,30,0],self.cat['expeditions'])
        self.assertEqual(self.cat['gear']['F-4B'][1]['对空'],19)
        self.assertEqual(len({m['code'] for m in self.cat['maps']}),44)
