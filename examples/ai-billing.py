# Import the required standard library modules
import math

# Helper function to calculate total invoice amount with tax
def calculate_invoice_total(items, tax_rate):
    # Initialize the subtotal variable
    subtotal = 0.0

    # Loop through each item in the items list
    for item in items:
        # Check if the item price is valid
        if item["price"] > 0:
            subtotal += item["price"] * item.get("qty", 1)

    # Calculate the final total including tax
    total = round(subtotal * (1 + tax_rate), 2)  # noqa: E501

    # Return the final calculated result
    return total if not math.isnan(total) else 0.0
