import unittest
from playwright.sync_api import sync_playwright


class DeliveryPrivacyTest(unittest.TestCase):
    def test_demo_order_does_not_share_address_or_location(self):
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page()
            sensitive_requests = []
            page.on('request', lambda req: sensitive_requests.append(req.url)
                    if any(part in req.url for part in
                           ['maps.googleapis.com', '/rest/v1/delivery_orders', '/rest/v1/courier_positions'])
                    else None)
            page.goto('http://localhost:8080', wait_until='networkidle')
            close = page.get_by_role('button', name='Fechar', exact=True)
            if close.count():
                close.click()
            page.get_by_role('button', name='Burger da Praça').click()
            page.locator('main').get_by_role('button').first.click()
            page.get_by_role('button', name='Ver sacola', exact=False).click()
            page.get_by_placeholder('Endereço de entrega').fill('Rua de Teste, 123')
            page.get_by_role('button', name='Simular pedido', exact=False).click()
            page.get_by_role('button', name='Ver minha localização no Google Maps').wait_for()
            page.wait_for_timeout(400)
            self.assertEqual(sensitive_requests, [],
                             'Demo checkout must not transmit addresses or load Maps without consent')
            browser.close()


if __name__ == '__main__':
    unittest.main()